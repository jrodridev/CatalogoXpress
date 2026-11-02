const express = require('express');
const router = express.Router();
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/categorias - Listar todas las categorías con conteo de productos (Público y Panel)
router.get('/', async (req, res) => {
  try {
    const db = await getDbPool();
    
    // Sincronizar por si se añadieron categorías en productos externamente
    try {
      await db.query(`
        INSERT IGNORE INTO categorias (nombre)
        SELECT DISTINCT categoria FROM productos
        WHERE categoria IS NOT NULL AND TRIM(categoria) != ''
      `);
    } catch (_) {}

    const [rows] = await db.query(`
      SELECT 
        c.id, 
        c.nombre, 
        COUNT(p.id) AS total_productos
      FROM categorias c
      LEFT JOIN productos p ON LOWER(TRIM(p.categoria)) = LOWER(TRIM(c.nombre))
      GROUP BY c.id, c.nombre
      ORDER BY c.nombre ASC
    `);

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });
  } catch (err) {
    console.error('Error al listar categorías:', err);
    res.status(500).json({ success: false, error: 'Error interno al consultar categorías' });
  }
});

// POST /api/categorias - Crear nueva categoría (Staff autorizado: superadmin, admin, gerente)
router.post('/', authenticate, requireRole('superadmin', 'admin', 'gerente'), async (req, res) => {
  try {
    const { nombre } = req.body;
    if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
      return res.status(400).json({ success: false, error: 'El nombre de la categoría es requerido.' });
    }

    const cleanName = nombre.trim();
    if (cleanName.length > 60) {
      return res.status(400).json({ success: false, error: 'El nombre no puede exceder 60 caracteres.' });
    }

    const db = await getDbPool();
    
    // Verificar si ya existe (insensible a mayúsculas/minúsculas)
    const [existing] = await db.query(
      'SELECT id, nombre FROM categorias WHERE LOWER(TRIM(nombre)) = LOWER(?) LIMIT 1',
      [cleanName]
    );

    if (existing.length > 0) {
      return res.status(409).json({ 
        success: false, 
        error: `La categoría "${existing[0].nombre}" ya existe.`,
        data: existing[0]
      });
    }

    const [result] = await db.query('INSERT INTO categorias (nombre) VALUES (?)', [cleanName]);
    
    res.status(201).json({
      success: true,
      message: 'Categoría creada con éxito.',
      data: {
        id: result.insertId,
        nombre: cleanName,
        total_productos: 0
      }
    });
  } catch (err) {
    console.error('Error al crear categoría:', err);
    res.status(500).json({ success: false, error: 'Error al registrar la categoría' });
  }
});

// PUT /api/categorias/:id - Renombrar categoría y actualizar productos asociados
router.put('/:id', authenticate, requireRole('superadmin', 'admin', 'gerente'), async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre } = req.body;

    if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
      return res.status(400).json({ success: false, error: 'El nombre de la categoría es requerido.' });
    }

    const cleanName = nombre.trim();
    const db = await getDbPool();

    const [cat] = await db.query('SELECT id, nombre FROM categorias WHERE id = ?', [id]);
    if (cat.length === 0) {
      return res.status(404).json({ success: false, error: 'Categoría no encontrada.' });
    }

    const oldName = cat[0].nombre;

    // Actualizar nombre en tabla categorias
    await db.query('UPDATE categorias SET nombre = ? WHERE id = ?', [cleanName, id]);

    // Actualizar nombre en todos los productos que usaban la categoría anterior
    await db.query('UPDATE productos SET categoria = ? WHERE categoria = ?', [cleanName, oldName]);

    res.json({
      success: true,
      message: 'Categoría actualizada con éxito.',
      data: { id: parseInt(id), nombre: cleanName }
    });
  } catch (err) {
    console.error('Error al actualizar categoría:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar la categoría' });
  }
});

// DELETE /api/categorias/:id - Eliminar categoría y reasignar productos a 'General'
router.delete('/:id', authenticate, requireRole('superadmin', 'admin', 'gerente'), async (req, res) => {
  try {
    const { id } = req.params;
    const db = await getDbPool();

    const [cat] = await db.query('SELECT id, nombre FROM categorias WHERE id = ?', [id]);
    if (cat.length === 0) {
      return res.status(404).json({ success: false, error: 'Categoría no encontrada.' });
    }

    const catName = cat[0].nombre;

    // Asegurar que exista la categoría 'General'
    await db.query("INSERT IGNORE INTO categorias (nombre) VALUES ('General')");

    // Reasignar productos a 'General' si usaban esta categoría
    await db.query("UPDATE productos SET categoria = 'General' WHERE categoria = ?", [catName]);

    // Eliminar la categoría
    await db.query('DELETE FROM categorias WHERE id = ?', [id]);

    res.json({
      success: true,
      message: `Categoría "${catName}" eliminada correctamente.`
    });
  } catch (err) {
    console.error('Error al eliminar categoría:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar la categoría' });
  }
});

module.exports = router;
