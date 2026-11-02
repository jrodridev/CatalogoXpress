const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/usuarios
router.get('/', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  const currentRole = (req.user.rol || '').toLowerCase();

  try {
    const db = await getDbPool();
    let sql = 'SELECT id, nombre, usuario, rol, estado, created_at FROM usuarios';
    if (currentRole === 'admin') {
      sql += " WHERE rol != 'superadmin'";
    }
    sql += " ORDER BY FIELD(rol, 'superadmin', 'admin', 'gerente', 'vendedor'), id ASC";

    const [rows] = await db.query(sql);
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    console.error('Error al listar usuarios:', err);
    res.status(500).json({ success: false, error: 'Error al consultar usuarios.' });
  }
});

// POST /api/usuarios
router.post('/', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  const currentRole = (req.user.rol || '').toLowerCase();
  const { nombre, usuario, password, rol, estado } = req.body;

  if (!nombre || !usuario || !password) {
    return res.status(400).json({ success: false, error: 'Nombre, usuario y contraseña son campos obligatorios.' });
  }

  const uName = usuario.toLowerCase().trim();
  if (uName.length < 3) {
    return res.status(400).json({ success: false, error: 'El nombre de usuario debe tener al menos 3 caracteres.' });
  }
  if (password.length < 4) {
    return res.status(400).json({ success: false, error: 'La contraseña debe tener al menos 4 caracteres.' });
  }

  const targetRole = (rol || 'vendedor').toLowerCase().trim();

  if (currentRole === 'admin' && !['gerente', 'vendedor'].includes(targetRole)) {
    return res.status(403).json({ success: false, error: 'Como Administrador solo puede registrar Gerentes o Vendedores.' });
  }

  const userEstado = (estado && estado.toLowerCase() === 'inactivo') ? 'inactivo' : 'activo';

  try {
    const db = await getDbPool();
    const [existing] = await db.query('SELECT id FROM usuarios WHERE usuario = ? LIMIT 1', [uName]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, error: `El usuario '${uName}' ya existe.` });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      'INSERT INTO usuarios (nombre, usuario, password_hash, rol, estado) VALUES (?, ?, ?, ?, ?)',
      [nombre.trim(), uName, hash, targetRole, userEstado]
    );

    res.status(201).json({
      success: true,
      message: `Usuario '${uName}' registrado correctamente como ${targetRole}.`,
      id: result.insertId
    });

  } catch (err) {
    console.error('Error al registrar usuario:', err);
    res.status(500).json({ success: false, error: 'Error al crear usuario.' });
  }
});

// PUT /api/usuarios/:id
router.put('/:id?', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  const currentRole = (req.user.rol || '').toLowerCase();
  const id = parseInt(req.params.id || req.body.id, 10);

  if (!id) {
    return res.status(400).json({ success: false, error: 'ID de usuario inválido.' });
  }

  try {
    const db = await getDbPool();
    const [rows] = await db.query('SELECT * FROM usuarios WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }
    const target = rows[0];

    if (target.rol === 'superadmin' && currentRole !== 'superadmin') {
      return res.status(403).json({ success: false, error: 'No tiene permisos para modificar la cuenta Superadmin.' });
    }

    const nombre = req.body.nombre !== undefined ? req.body.nombre.trim() : target.nombre;
    const estado = req.body.estado !== undefined ? req.body.estado : target.estado;
    let rol = target.rol;

    if (req.body.rol) {
      const newRol = req.body.rol.toLowerCase().trim();
      if (currentRole === 'superadmin') rol = newRol;
      else if (currentRole === 'admin' && ['gerente', 'vendedor'].includes(newRol)) rol = newRol;
    }

    if (req.body.password && req.body.password.trim()) {
      if (req.body.password.length < 4) {
        return res.status(400).json({ success: false, error: 'La nueva contraseña debe tener al menos 4 caracteres.' });
      }
      const hash = await bcrypt.hash(req.body.password.trim(), 10);
      await db.query('UPDATE usuarios SET nombre = ?, rol = ?, estado = ?, password_hash = ? WHERE id = ?', [
        nombre, rol, estado, hash, id
      ]);
    } else {
      await db.query('UPDATE usuarios SET nombre = ?, rol = ?, estado = ? WHERE id = ?', [
        nombre, rol, estado, id
      ]);
    }

    res.json({ success: true, message: 'Usuario actualizado correctamente.' });

  } catch (err) {
    console.error('Error al actualizar usuario:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar usuario.' });
  }
});

// DELETE /api/usuarios/:id
router.delete('/:id?', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  const currentRole = (req.user.rol || '').toLowerCase();
  const id = parseInt(req.params.id || req.query.id || req.body.id, 10);

  if (!id) {
    return res.status(400).json({ success: false, error: 'ID de usuario inválido.' });
  }

  if (id === req.user.id) {
    return res.status(400).json({ success: false, error: 'No puede eliminar su propia cuenta activa.' });
  }

  try {
    const db = await getDbPool();
    const [rows] = await db.query('SELECT * FROM usuarios WHERE id = ? LIMIT 1', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }
    const target = rows[0];

    if (target.usuario === 'superadmin') {
      return res.status(403).json({ success: false, error: 'No es posible eliminar la cuenta principal de Superadmin.' });
    }

    if (target.rol === 'superadmin' && currentRole !== 'superadmin') {
      return res.status(403).json({ success: false, error: 'Acceso denegado.' });
    }

    await db.query('DELETE FROM usuarios WHERE id = ?', [id]);
    res.json({ success: true, message: `Usuario '${target.usuario}' eliminado correctamente.` });

  } catch (err) {
    console.error('Error al eliminar usuario:', err);
    res.status(500).json({ success: false, error: 'Error al eliminar usuario.' });
  }
});

module.exports = router;
