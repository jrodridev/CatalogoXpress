const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { getDbPool } = require('../config/db');
const { authenticate, requireRole, JWT_SECRET } = require('../middlewares/auth');

// GET /api/productos (Público y Panel)
router.get('/', async (req, res) => {
  const { search, categoria, panel } = req.query;

  // Comprobar si el usuario es staff mediante token opcional
  let isStaff = false;
  let token = null;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (['superadmin', 'admin', 'gerente', 'vendedor'].includes(decoded.rol)) {
        isStaff = true;
      }
    } catch (e) {}
  }

  try {
    const db = await getDbPool();
    let sql = 'SELECT id, nombre, descripcion, categoria, precio, stock, tiempo_entrega, imagen_url, destacado, estado, created_at FROM productos WHERE 1=1';
    const params = [];

    if (!panel && !isStaff) {
      sql += " AND estado = 'Activo'";
    }

    if (search) {
      sql += ' AND (nombre LIKE ? OR descripcion LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    if (categoria && categoria !== 'Todos') {
      sql += ' AND categoria = ?';
      params.push(categoria);
    }

    sql += ' ORDER BY destacado DESC, id DESC';

    const [rows] = await db.query(sql, params);

    const formatted = rows.map(p => ({
      ...p,
      id: parseInt(p.id, 10),
      precio: parseFloat(p.precio),
      stock: parseInt(p.stock, 10),
      destacado: Boolean(p.destacado),
      disponible: p.stock > 0 && p.estado === 'Activo'
    }));

    res.json({
      success: true,
      count: formatted.length,
      data: formatted
    });

  } catch (err) {
    console.error('Error al listar productos:', err);
    res.status(500).json({ success: false, error: 'Error al obtener productos.' });
  }
});

// POST /api/productos (Superadmin, Admin, Gerente)
router.post('/', authenticate, requireRole(['superadmin', 'admin', 'gerente']), async (req, res) => {
  const { nombre, descripcion, categoria, precio, stock, tiempo_entrega, imagen_url, destacado, estado } = req.body;

  if (!nombre) {
    return res.status(400).json({ success: false, error: 'El nombre del producto es obligatorio.' });
  }

  const pPrecio = parseFloat(precio) || 0;
  if (pPrecio < 0) {
    return res.status(400).json({ success: false, error: 'El precio no puede ser negativo.' });
  }

  const pStock = parseInt(stock, 10) || 0;
  const pCategoria = categoria || 'General';
  const pEntrega = (tiempo_entrega && typeof tiempo_entrega === 'string') ? tiempo_entrega.trim() : '';
  const pImg = imagen_url || 'assets/img/sistema/default_product.svg';
  const pDestacado = destacado ? 1 : 0;
  const pEstado = (estado && estado.toLowerCase() === 'inactivo') ? 'Inactivo' : 'Activo';

  try {
    const db = await getDbPool();
    if (pCategoria && pCategoria.trim()) {
      try { await db.query('INSERT IGNORE INTO categorias (nombre) VALUES (?)', [pCategoria.trim()]); } catch (_) {}
    }
    const [result] = await db.query(`
      INSERT INTO productos (nombre, descripcion, categoria, precio, stock, tiempo_entrega, imagen_url, destacado, estado)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [nombre.trim(), descripcion || '', pCategoria, pPrecio, pStock, pEntrega, pImg, pDestacado, pEstado]);

    res.status(201).json({
      success: true,
      message: 'Producto creado correctamente.',
      id: result.insertId
    });

  } catch (err) {
    console.error('Error al crear producto:', err);
    res.status(500).json({ success: false, error: 'Error al registrar el producto.' });
  }
});

// PUT /api/productos/:id (o /api/productos con id en body)
router.put('/:id?', authenticate, requireRole(['superadmin', 'admin', 'gerente']), async (req, res) => {
  const id = parseInt(req.params.id || req.body.id, 10);
  if (!id) {
    return res.status(400).json({ success: false, error: 'ID de producto inválido.' });
  }

  const db = await getDbPool();

  try {
    // Caso: Ajuste rápido de stock
    if (req.body.action === 'adjust_stock') {
      const delta = parseInt(req.body.delta, 10) || 0;
      await db.query('UPDATE productos SET stock = GREATEST(0, stock + ?) WHERE id = ?', [delta, id]);
      const [rows] = await db.query('SELECT stock FROM productos WHERE id = ?', [id]);
      const newStock = rows[0]?.stock || 0;
      return res.json({ success: true, message: 'Stock actualizado.', new_stock: newStock });
    }

    const [currRows] = await db.query('SELECT * FROM productos WHERE id = ? LIMIT 1', [id]);
    if (currRows.length === 0) {
      return res.status(404).json({ success: false, error: 'Producto no encontrado.' });
    }
    const curr = currRows[0];

    const nombre        = req.body.nombre !== undefined ? req.body.nombre : curr.nombre;
    const descripcion   = req.body.descripcion !== undefined ? req.body.descripcion : curr.descripcion;
    const categoria     = req.body.categoria !== undefined ? req.body.categoria : curr.categoria;
    const precio        = req.body.precio !== undefined ? parseFloat(req.body.precio) : curr.precio;
    const stock         = req.body.stock !== undefined ? parseInt(req.body.stock, 10) : curr.stock;
    const tiempoEntrega = req.body.tiempo_entrega !== undefined ? req.body.tiempo_entrega : curr.tiempo_entrega;
    const imagenUrl     = req.body.imagen_url !== undefined ? req.body.imagen_url : curr.imagen_url;
    const destacado     = req.body.destacado !== undefined ? (req.body.destacado ? 1 : 0) : curr.destacado;
    const estado        = req.body.estado !== undefined ? req.body.estado : curr.estado;

    await db.query(`
      UPDATE productos SET
        nombre = ?,
        descripcion = ?,
        categoria = ?,
        precio = ?,
        stock = ?,
        tiempo_entrega = ?,
        imagen_url = ?,
        destacado = ?,
        estado = ?
      WHERE id = ?
    `, [nombre, descripcion, categoria, precio, stock, tiempoEntrega, imagenUrl, destacado, estado, id]);

    res.json({ success: true, message: 'Producto actualizado correctamente.' });

  } catch (err) {
    console.error('Error al actualizar producto:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar el producto.' });
  }
});

// DELETE /api/productos/:id
router.delete('/:id?', authenticate, requireRole(['superadmin', 'admin', 'gerente']), async (req, res) => {
  const id = parseInt(req.params.id || req.query.id || req.body.id, 10);
  if (!id) {
    return res.status(400).json({ success: false, error: 'ID de producto inválido.' });
  }

  const hard = req.query.hard === '1';

  try {
    const db = await getDbPool();
    if (hard) {
      await db.query('DELETE FROM productos WHERE id = ?', [id]);
      res.json({ success: true, message: 'Producto eliminado permanentemente.' });
    } else {
      await db.query("UPDATE productos SET estado = 'Inactivo' WHERE id = ?", [id]);
      res.json({ success: true, message: 'Producto marcado como Inactivo.' });
    }
  } catch (err) {
    console.error('Error al eliminar producto:', err);
    res.status(500).json({ success: false, error: 'Error al procesar eliminación.' });
  }
});

module.exports = router;
