const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_catalogoxpress_jwt_2026_xyz';

function authenticate(req, res, next) {
  let token = null;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Sesión no iniciada o token ausente.',
      code: 'UNAUTHORIZED'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      error: 'Token inválido o sesión expirada.',
      code: 'INVALID_TOKEN'
    });
  }
}

function requireRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'No autenticado.' });
    }

    const userRole = (req.user.rol || '').toLowerCase();

    // Superadmin siempre tiene acceso completo
    if (userRole === 'superadmin') {
      return next();
    }

    const rolesList = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
    const rolesLower = rolesList.map(r => r.toLowerCase());

    if (!rolesLower.includes(userRole)) {
      return res.status(403).json({
        success: false,
        error: 'Acceso denegado. Permisos insuficientes.',
        code: 'FORBIDDEN'
      });
    }

    next();
  };
}

module.exports = { authenticate, requireRole, JWT_SECRET };
