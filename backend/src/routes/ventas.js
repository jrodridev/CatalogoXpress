const express = require('express');
const router = express.Router();
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/ventas
router.get('/', authenticate, requireRole(['superadmin', 'admin', 'gerente', 'vendedor']), async (req, res) => {
  const user = req.user;
  const userRole = (user.rol || '').toLowerCase();
  const userId = user.id;
  const { hoy } = req.query;

  try {
    const db = await getDbPool();
    let sql = 'SELECT id, producto_id, producto_nombre, detalle_productos, cantidad, total, vendedor_id, vendedor_nombre, metodo_pago, cliente_nombre, notas, estado, fecha FROM ventas WHERE 1=1';
    const params = [];

    if (userRole === 'vendedor') {
      sql += ' AND vendedor_id = ?';
      params.push(userId);
    }

    if (hoy === '1') {
      sql += ' AND DATE(fecha) = CURDATE()';
    }

    sql += ' ORDER BY id DESC LIMIT 100';

    const [rows] = await db.query(sql, params);

    // Métricas de hoy
    let statsSql = 'SELECT COUNT(*) AS total_ventas, COALESCE(SUM(total), 0) AS monto_total FROM ventas WHERE DATE(fecha) = CURDATE()';
    const statsParams = [];
    if (userRole === 'vendedor') {
      statsSql += ' AND vendedor_id = ?';
      statsParams.push(userId);
    }
    const [statsRows] = await db.query(statsSql, statsParams);
    const stats = statsRows[0] || { total_ventas: 0, monto_total: 0 };

    res.json({
      success: true,
      count: rows.length,
      hoy: {
        total_transacciones: parseInt(stats.total_ventas, 10),
        monto_acumulado: parseFloat(stats.monto_total)
      },
      data: rows.map(v => ({
        ...v,
        id: parseInt(v.id, 10),
        cantidad: parseInt(v.cantidad, 10),
        total: parseFloat(v.total)
      }))
    });

  } catch (err) {
    console.error('Error al obtener ventas:', err);
    res.status(500).json({ success: false, error: 'Error al consultar historial de ventas.' });
  }
});

// POST /api/ventas (Registrar Venta & Descontar Stock con Transacción)
router.post('/', authenticate, requireRole(['superadmin', 'admin', 'gerente', 'vendedor']), async (req, res) => {
  const user = req.user;
  const { producto_id, cantidad, items, metodo_pago, cliente_nombre, notas } = req.body;

  let saleItems = [];
  if (Array.isArray(items) && items.length > 0) {
    saleItems = items;
  } else if (producto_id) {
    saleItems = [{ producto_id: parseInt(producto_id, 10), cantidad: parseInt(cantidad, 10) || 1 }];
  }

  if (saleItems.length === 0) {
    return res.status(400).json({ success: false, error: 'Debe especificar al menos un producto a vender.' });
  }

  const metodoPago = metodo_pago || 'QR / Transferencia';
  const clienteNombre = cliente_nombre || 'Cliente General';
  const notasVenta = notas || '';

  const pool = await getDbPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    let grandTotal = 0;
    let totalCantidad = 0;
    const detalleArray = [];
    let primerProductoId = null;
    let primerProductoNombre = '';

    for (const item of saleItems) {
      const pId = parseInt(item.producto_id, 10);
      const pCant = parseInt(item.cantidad, 10) || 1;

      if (!pId || pCant <= 0) {
        throw new Error('Parámetros de producto o cantidad inválidos.');
      }

      // Bloqueo de fila FOR UPDATE
      const [prodRows] = await connection.query(
        'SELECT id, nombre, precio, stock, estado FROM productos WHERE id = ? FOR UPDATE',
        [pId]
      );

      if (prodRows.length === 0) {
        throw new Error(`El producto #${pId} no existe.`);
      }

      const prod = prodRows[0];

      if (prod.estado !== 'Activo') {
        throw new Error(`El producto '${prod.nombre}' no se encuentra activo.`);
      }

      if (prod.stock < pCant) {
        throw new Error(`Stock insuficiente para '${prod.nombre}'. Disponible: ${prod.stock} uds, solicitado: ${pCant} uds.`);
      }

      // Descontar stock atómicamente
      await connection.query('UPDATE productos SET stock = stock - ? WHERE id = ?', [pCant, pId]);

      const subtotal = parseFloat(prod.precio) * pCant;
      grandTotal += subtotal;
      totalCantidad += pCant;

      detalleArray.push({
        id: pId,
        nombre: prod.nombre,
        cantidad: pCant,
        precio: parseFloat(prod.precio),
        subtotal
      });

      if (!primerProductoId) {
        primerProductoId = pId;
        primerProductoNombre = prod.nombre;
      }
    }

    if (detalleArray.length > 1) {
      primerProductoNombre = `${detalleArray.length} productos (Pedido combinado)`;
    }

    const detalleJson = JSON.stringify(detalleArray);

    const [insertResult] = await connection.query(`
      INSERT INTO ventas (
        producto_id, producto_nombre, detalle_productos, cantidad, total,
        vendedor_id, vendedor_nombre, metodo_pago, cliente_nombre, notas, estado
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completada')
    `, [
      primerProductoId, primerProductoNombre, detalleJson, totalCantidad, grandTotal,
      user.id, user.nombre || user.usuario, metodoPago, clienteNombre, notasVenta
    ]);

    await connection.commit();

    res.status(201).json({
      success: true,
      message: '¡Venta registrada con éxito y stock descontado!',
      venta: {
        id: insertResult.insertId,
        total: grandTotal,
        cantidad: totalCantidad,
        metodo_pago: metodoPago,
        cliente_nombre: clienteNombre,
        vendedor: user.nombre || user.usuario,
        detalle: detalleArray
      }
    });

  } catch (err) {
    await connection.rollback();
    console.error('Error en transacción de venta:', err.message);
    res.status(400).json({ success: false, error: err.message });
  } finally {
    connection.release();
  }
});

module.exports = router;
