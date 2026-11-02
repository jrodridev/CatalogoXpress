const express = require('express');
const router = express.Router();
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/reportes
// Acceso: superadmin, admin, gerente
router.get('/', authenticate, requireRole(['superadmin', 'admin', 'gerente']), async (req, res) => {
  const { periodo = 'diario', fecha_inicio, fecha_fin } = req.query;

  try {
    const db = await getDbPool();

    // 1. Construir condición de fecha segura y parametrizada
    let dateCondition = '1=1';
    const params = [];
    let periodoLabel = 'Hoy (Diario)';

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

    if (periodo === 'diario') {
      dateCondition = 'DATE(fecha) = CURDATE()';
      periodoLabel = 'Hoy';
    } else if (periodo === 'semanal') {
      dateCondition = 'fecha >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
      periodoLabel = 'Últimos 7 Días';
    } else if (periodo === 'mensual') {
      dateCondition = 'MONTH(fecha) = MONTH(CURDATE()) AND YEAR(fecha) = YEAR(CURDATE())';
      periodoLabel = 'Este Mes';
    } else if (periodo === 'anual') {
      dateCondition = 'YEAR(fecha) = YEAR(CURDATE())';
      periodoLabel = 'Este Año';
    } else if (periodo === 'personalizado') {
      if (fecha_inicio && dateRegex.test(fecha_inicio) && fecha_fin && dateRegex.test(fecha_fin)) {
        dateCondition = 'DATE(fecha) BETWEEN ? AND ?';
        params.push(fecha_inicio, fecha_fin);
        periodoLabel = `Del ${fecha_inicio} al ${fecha_fin}`;
      } else if (fecha_inicio && dateRegex.test(fecha_inicio)) {
        dateCondition = 'DATE(fecha) >= ?';
        params.push(fecha_inicio);
        periodoLabel = `Desde ${fecha_inicio}`;
      } else {
        dateCondition = 'DATE(fecha) = CURDATE()';
        periodoLabel = 'Hoy';
      }
    }

    // 2. Resumen Numérico de Ventas en el Período
    const [salesSummaryRows] = await db.query(`
      SELECT 
        COUNT(*) AS total_transacciones,
        COALESCE(SUM(total), 0) AS total_vendido,
        COALESCE(SUM(cantidad), 0) AS unidades_vendidas,
        COALESCE(SUM(CASE WHEN LOWER(metodo_pago) LIKE '%qr%' OR LOWER(metodo_pago) LIKE '%transferencia%' THEN total ELSE 0 END), 0) AS total_qr,
        COALESCE(SUM(CASE WHEN LOWER(metodo_pago) LIKE '%efectivo%' THEN total ELSE 0 END), 0) AS total_efectivo
      FROM ventas
      WHERE estado = 'completada' AND ${dateCondition}
    `, params);

    const summary = salesSummaryRows[0] || {
      total_transacciones: 0,
      total_vendido: 0,
      unidades_vendidas: 0,
      total_qr: 0,
      total_efectivo: 0
    };

    // 3. Inventario Disponible en Stock Actual
    const [invRows] = await db.query(`
      SELECT
        COUNT(*) AS total_productos,
        COALESCE(SUM(stock), 0) AS unidades_disponibles,
        COALESCE(SUM(stock * precio), 0) AS valor_stock_total,
        COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS productos_agotados,
        COALESCE(SUM(CASE WHEN stock > 0 AND stock <= 5 THEN 1 ELSE 0 END), 0) AS productos_bajo_stock
      FROM productos
    `);

    const inventario = invRows[0] || {
      total_productos: 0,
      unidades_disponibles: 0,
      valor_stock_total: 0,
      productos_agotados: 0,
      productos_bajo_stock: 0
    };

    // 4. Ranking de Productos (Más vendido y Menos vendido en el período)
    const [rankingRows] = await db.query(`
      SELECT 
        p.id,
        p.nombre,
        p.categoria,
        p.precio,
        p.stock AS stock_disponible,
        p.imagen_url,
        COALESCE(v.unidades_vendidas, 0) AS unidades_vendidas,
        COALESCE(v.total_generado, 0) AS total_generado
      FROM productos p
      LEFT JOIN (
        SELECT 
          producto_id,
          COALESCE(SUM(cantidad), 0) AS unidades_vendidas,
          COALESCE(SUM(total), 0) AS total_generado
        FROM ventas
        WHERE estado = 'completada' AND ${dateCondition}
        GROUP BY producto_id
      ) v ON p.id = v.producto_id
      ORDER BY unidades_vendidas DESC, total_generado DESC, p.id ASC
    `, params);

    let productoMasVendido = null;
    let productoMenosVendido = null;

    if (rankingRows.length > 0) {
      // El primero con unidades > 0 es el más vendido
      const topSeller = rankingRows.find(r => r.unidades_vendidas > 0);
      productoMasVendido = topSeller || {
        nombre: 'Sin ventas en el período',
        unidades_vendidas: 0,
        total_generado: 0
      };

      // El último en ranking (menor rotación)
      const leastSeller = rankingRows[rankingRows.length - 1];
      productoMenosVendido = leastSeller;
    }

    // 5. Detalle de Transacciones del Período
    const [ventasDetalle] = await db.query(`
      SELECT 
        id,
        producto_id,
        producto_nombre,
        detalle_productos,
        cantidad,
        total,
        metodo_pago,
        cliente_nombre,
        vendedor_nombre,
        fecha
      FROM ventas
      WHERE estado = 'completada' AND ${dateCondition}
      ORDER BY fecha DESC
      LIMIT 100
    `, params);

    res.json({
      success: true,
      periodo: {
        tipo: periodo,
        label: periodoLabel,
        fecha_inicio: fecha_inicio || null,
        fecha_fin: fecha_fin || null
      },
      ventas: {
        total_ingresos: parseFloat(summary.total_vendido || 0),
        total_transacciones: parseInt(summary.total_transacciones || 0, 10),
        unidades_vendidas: parseInt(summary.unidades_vendidas || 0, 10),
        ingresos_qr: parseFloat(summary.total_qr || 0),
        ingresos_efectivo: parseFloat(summary.total_efectivo || 0)
      },
      inventario: {
        total_productos: parseInt(inventario.total_productos || 0, 10),
        unidades_disponibles: parseInt(inventario.unidades_disponibles || 0, 10),
        valor_stock_total: parseFloat(inventario.valor_stock_total || 0),
        productos_agotados: parseInt(inventario.productos_agotados || 0, 10),
        productos_bajo_stock: parseInt(inventario.productos_bajo_stock || 0, 10)
      },
      producto_mas_vendido: productoMasVendido,
      producto_menos_vendido: productoMenosVendido,
      ranking: rankingRows,
      transacciones: ventasDetalle
    });

  } catch (err) {
    console.error('Error al generar reportes:', err);
    res.status(500).json({
      success: false,
      error: 'Error interno al procesar los reportes de ventas e inventario.'
    });
  }
});

module.exports = router;
