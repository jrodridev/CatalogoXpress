const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { getDbPool } = require('../config/db');
const { authenticate } = require('../middlewares/auth');

// GET /api/perfil
router.get('/', authenticate, async (req, res) => {
  const userId = req.user.id;

  try {
    const db = await getDbPool();
    const [rows] = await db.query(
      'SELECT id, nombre, usuario, rol, estado, created_at FROM usuarios WHERE id = ? LIMIT 1',
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    console.error('Error al obtener perfil:', err);
    res.status(500).json({ success: false, error: 'Error al consultar perfil.' });
  }
});

// PUT /api/perfil (o POST)
const handleUpdateProfile = async (req, res) => {
  const userId = req.user.id;
  const { nombre, usuario, password_actual, password_nueva } = req.body;

  if (!nombre || !usuario) {
    return res.status(400).json({ success: false, error: 'Nombre y usuario son obligatorios.' });
  }

  const uName = usuario.toLowerCase().trim();
  if (uName.length < 3) {
    return res.status(400).json({ success: false, error: 'El nombre de usuario debe tener al menos 3 caracteres.' });
  }

  try {
    const db = await getDbPool();
    const [rows] = await db.query('SELECT * FROM usuarios WHERE id = ? LIMIT 1', [userId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado.' });
    }
    const current = rows[0];

    // Verificar si cambió el usuario y si está ocupado
    if (uName !== current.usuario) {
      const [check] = await db.query('SELECT id FROM usuarios WHERE usuario = ? AND id != ? LIMIT 1', [uName, userId]);
      if (check.length > 0) {
        return res.status(409).json({ success: false, error: `El nombre de usuario '${uName}' ya está en uso.` });
      }
    }

    let cambiarPassword = Boolean(password_nueva && password_nueva.trim());

    if (cambiarPassword) {
      if (!password_actual) {
        return res.status(400).json({ success: false, error: 'Debe ingresar su contraseña actual para establecer una nueva.' });
      }

      const match = await bcrypt.compare(password_actual, current.password_hash);
      if (!match) {
        return res.status(401).json({ success: false, error: 'La contraseña actual ingresada es incorrecta.' });
      }

      if (password_nueva.length < 6) {
        return res.status(400).json({ success: false, error: 'La nueva contraseña debe tener al menos 6 caracteres por seguridad.' });
      }

      const newHash = await bcrypt.hash(password_nueva.trim(), 10);
      await db.query(
        'UPDATE usuarios SET nombre = ?, usuario = ?, password_hash = ? WHERE id = ?',
        [nombre.trim(), uName, newHash, userId]
      );
    } else {
      await db.query(
        'UPDATE usuarios SET nombre = ?, usuario = ? WHERE id = ?',
        [nombre.trim(), uName, userId]
      );
    }

    res.json({
      success: true,
      message: cambiarPassword 
        ? '¡Información y contraseña actualizadas exitosamente!' 
        : 'Información de usuario actualizada exitosamente.',
      user: {
        id: userId,
        nombre: nombre.trim(),
        usuario: uName,
        rol: current.rol
      }
    });

  } catch (err) {
    console.error('Error al actualizar perfil:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar perfil.' });
  }
};

router.put('/', authenticate, handleUpdateProfile);
router.post('/', authenticate, handleUpdateProfile);

module.exports = router;
