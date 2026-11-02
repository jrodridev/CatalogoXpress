const express = require('express');
const router = express.Router();
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/dashboard
router.get('/', authenticate, requireRole(['superadmin', 'admin', 'gerente', 'vendedor']), async (req, res) => {
  const role = (req.user.rol || '').toLowerCase();
  const userId = req.user.id;

  try {
    const db = await getDbPool();

    // 1. Estadísticas de Productos
    const [prodRows] = await db.query(`
      SELECT
        COUNT(*) AS total_productos,
        SUM(CASE WHEN estado = 'Activo' THEN 1 ELSE 0 END) AS productos_activos,
        SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END) AS productos_agotados,
        SUM(CASE WHEN stock > 0 AND stock <= 5 THEN 1 ELSE 0 END) AS productos_bajo_stock
      FROM productos
    `);
    const prodStats = prodRows[0] || {};

    // 2. Ventas de Hoy
    let salesTodaySql = `
      SELECT
        COUNT(*) AS ventas_hoy_cantidad,
        COALESCE(SUM(total), 0) AS ventas_hoy_monto,
        COALESCE(SUM(cantidad), 0) AS unidades_hoy
      FROM ventas
      WHERE DATE(fecha) = CURDATE() AND estado = 'completada'
    `;
    const todayParams = [];
    if (role === 'vendedor') {
      salesTodaySql += ' AND vendedor_id = ?';
      todayParams.push(userId);
    }
    const [todayRows] = await db.query(salesTodaySql, todayParams);
    const salesToday = todayRows[0] || {};

    // 3. Ventas del Mes
    let salesMonthSql = `
      SELECT
        COUNT(*) AS ventas_mes_cantidad,
        COALESCE(SUM(total), 0) AS ventas_mes_monto
      FROM ventas
      WHERE MONTH(fecha) = MONTH(CURDATE()) AND YEAR(fecha) = YEAR(CURDATE()) AND estado = 'completada'
    `;
    const monthParams = [];
    if (role === 'vendedor') {
      salesMonthSql += ' AND vendedor_id = ?';
      monthParams.push(userId);
    }
    const [monthRows] = await db.query(salesMonthSql, monthParams);
    const salesMonth = monthRows[0] || {};

    // 4. Últimas ventas
    let recentSql = 'SELECT id, producto_nombre, total, cantidad, metodo_pago, vendedor_nombre, cliente_nombre, fecha FROM ventas';
    const recentParams = [];
    if (role === 'vendedor') {
      recentSql += ' WHERE vendedor_id = ?';
      recentParams.push(userId);
    }
    recentSql += ' ORDER BY id DESC LIMIT 6';
    const [recentSales] = await db.query(recentSql, recentParams);

    // 5. Total de usuarios (si es superadmin o admin)
    let totalUsuarios = 0;
    if (['superadmin', 'admin'].includes(role)) {
      const [userRows] = await db.query('SELECT COUNT(*) AS total FROM usuarios');
      totalUsuarios = userRows[0]?.total || 0;
    }

    res.json({
      success: true,
      role,
      kpis: {
        productos_total: parseInt(prodStats.total_productos || 0, 10),
        productos_activos: parseInt(prodStats.productos_activos || 0, 10),
        productos_agotados: parseInt(prodStats.productos_agotados || 0, 10),
        productos_bajo_stock: parseInt(prodStats.productos_bajo_stock || 0, 10),
        ventas_hoy_cantidad: parseInt(salesToday.ventas_hoy_cantidad || 0, 10),
        ventas_hoy_monto: parseFloat(salesToday.ventas_hoy_monto || 0),
        unidades_hoy: parseInt(salesToday.unidades_hoy || 0, 10),
        ventas_mes_monto: parseFloat(salesMonth.ventas_mes_monto || 0),
        usuarios_total: parseInt(totalUsuarios, 10)
      },
      ultimas_ventas: recentSales
    });

  } catch (err) {
    console.error('Error al cargar dashboard:', err);
    res.status(500).json({ success: false, error: 'Error al consultar métricas del dashboard.' });
  }
});

module.exports = router;
