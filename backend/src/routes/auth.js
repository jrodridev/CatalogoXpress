const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getDbPool } = require('../config/db');
const { authenticate, JWT_SECRET } = require('../middlewares/auth');

// Regla 4: Bloqueo anti-fuerza bruta tras 5 intentos fallidos consecutivos (15 minutos)
const loginAttempts = new Map(); // key -> { attempts, blockedUntil }

function getAttemptKey(req, usuario) {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  return `${ip}_${(usuario || '').toLowerCase().trim()}`;
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { usuario, password } = req.body;

  if (!usuario || !password) {
    return res.status(400).json({ success: false, error: 'Por favor ingrese usuario y contraseña.' });
  }

  const attemptKey = getAttemptKey(req, usuario);
  const now = Date.now();
  const attemptInfo = loginAttempts.get(attemptKey);

  if (attemptInfo && attemptInfo.blockedUntil && attemptInfo.blockedUntil > now) {
    const minutesLeft = Math.ceil((attemptInfo.blockedUntil - now) / 60000);
    return res.status(429).json({
      success: false,
      error: `Acceso bloqueado temporalmente por seguridad tras 5 intentos fallidos consecutivos. Intente de nuevo en ${minutesLeft} minuto(s).`
    });
  }

  const registerFailedAttempt = () => {
    const info = loginAttempts.get(attemptKey) || { attempts: 0, blockedUntil: 0 };
    info.attempts += 1;
    if (info.attempts >= 5) {
      info.blockedUntil = Date.now() + 15 * 60 * 1000; // 15 minutos
      info.attempts = 0;
    }
    loginAttempts.set(attemptKey, info);
  };

  try {
    const db = await getDbPool();
    const [rows] = await db.query(
      'SELECT id, nombre, usuario, password_hash, rol, estado FROM usuarios WHERE usuario = ? LIMIT 1',
      [usuario.trim()]
    );

    if (rows.length === 0) {
      registerFailedAttempt();
      return res.status(401).json({ success: false, error: 'Credenciales inválidas. Usuario no encontrado.' });
    }

    const user = rows[0];

    if (user.estado !== 'activo') {
      return res.status(403).json({ success: false, error: 'Esta cuenta de usuario se encuentra inactiva.' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      registerFailedAttempt();
      return res.status(401).json({ success: false, error: 'Contraseña incorrecta.' });
    }

    // Login exitoso: limpiar contador de intentos fallidos
    loginAttempts.delete(attemptKey);

    const token = jwt.sign(
      { id: user.id, usuario: user.usuario, nombre: user.nombre, rol: user.rol },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000
    });

    const redirects = {
      superadmin: '/panel/superadmin',
      admin:      '/panel/admin',
      gerente:    '/panel/gerente',
      vendedor:   '/panel/vendedor'
    };
    const targetPanel = redirects[user.rol] || '/panel/vendedor';

    res.json({
      success: true,
      message: 'Inicio de sesión exitoso.',
      token,
      user: {
        id: user.id,
        nombre: user.nombre,
        usuario: user.usuario,
        rol: user.rol
      },
      redirect: targetPanel
    });

  } catch (err) {
    console.error('Error en login:', err);
    res.status(500).json({ success: false, error: 'Error interno en el servidor.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ success: true, message: 'Sesión cerrada correctamente.' });
});

// GET /api/auth/validar-sesion
router.get('/validar-sesion', (req, res) => {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.json({ authenticated: false, user: null });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({
      authenticated: true,
      user: {
        id: decoded.id,
        usuario: decoded.usuario,
        nombre: decoded.nombre,
        rol: decoded.rol
      }
    });
  } catch (err) {
    res.json({ authenticated: false, user: null });
  }
});

module.exports = router;
