const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('dotenv').config();

const { getDbPool } = require('./src/config/db');

const authRoutes = require('./src/routes/auth');
const configRoutes = require('./src/routes/config');
const productosRoutes = require('./src/routes/productos');
const ventasRoutes = require('./src/routes/ventas');
const usuariosRoutes = require('./src/routes/usuarios');
const perfilRoutes = require('./src/routes/perfil');
const subirImagenRoutes = require('./src/routes/subir_imagen');
const dashboardRoutes = require('./src/routes/dashboard');
const reportesRoutes = require('./src/routes/reportes');
const categoriasRoutes = require('./src/routes/categorias');

const app = express();
const PORT = process.env.PORT || 3001;

const rateLimit = require('express-rate-limit');

// Middlewares globales

// Regla 2: CORS Estricto y Cerrado (Zero comodines '*')
const rawAllowed = [
  process.env.FRONTEND_URL,
  process.env.ALLOWED_DOMAINS,
  process.env.CLIENT_URL,
  'http://localhost:5173',
  'http://127.0.0.1:5173'
].filter(Boolean).join(',');

const allowedOrigins = Array.from(new Set(
  rawAllowed.split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean)
));

app.use(cors({
  origin: (origin, callback) => {
    // Permitir solicitudes directas o del mismo origen (sin cabecera Origin como navegadores directos o curl)
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`Acceso bloqueado por política CORS estricta: Origen '${origin}' no autorizado en .env`));
  },
  credentials: true
}));

// Regla 4: Rate Limiting Global
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 500, // Máximo 500 solicitudes por IP por ventana
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Demasiadas solicitudes desde esta dirección IP. Intente más tarde.'
  }
});
app.use('/api', globalLimiter);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Servir carpeta de subidas con resolución inteligente y detección MIME robusta
const serveUploadFile = (filePath, res) => {
  try {
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    fs.readSync(fd, header, 0, 12, 0);
    fs.closeSync(fd);

    if (header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) {
      res.type('image/png');
    } else if (header[0] === 0xFF && header[1] === 0xD8 && header[2] === 0xFF) {
      res.type('image/jpeg');
    } else if (header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8, 12).toString() === 'WEBP') {
      res.type('image/webp');
    }
  } catch (e) {}

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.sendFile(filePath);
};

app.use('/uploads/:folder/:file', (req, res, next) => {
  const { folder, file } = req.params;
  const directPath = path.join(__dirname, 'uploads', folder, file);
  if (fs.existsSync(directPath)) {
    return serveUploadFile(directPath, res);
  }
  const altFolder = folder === 'sistema' ? 'productos' : 'sistema';
  const altPath = path.join(__dirname, 'uploads', altFolder, file);
  if (fs.existsSync(altPath)) {
    return serveUploadFile(altPath, res);
  }
  const rootPath = path.join(__dirname, 'uploads', file);
  if (fs.existsSync(rootPath)) {
    return serveUploadFile(rootPath, res);
  }
  next();
});

app.use('/uploads/:file', (req, res, next) => {
  const file = req.params.file;
  const candidates = [
    path.join(__dirname, 'uploads', 'sistema', file),
    path.join(__dirname, 'uploads', 'productos', file),
    path.join(__dirname, 'uploads', file)
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return serveUploadFile(p, res);
    }
  }
  next();
});

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, '../frontend'), {
  extensions: ['html', 'htm']
}));

// Rutas de API
app.use('/api/auth', authRoutes);
app.use('/api/config', configRoutes);
app.use('/api/productos', productosRoutes);
app.use('/api/ventas', ventasRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/perfil', perfilRoutes);
app.use('/api/subir-imagen', subirImagenRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reportes', reportesRoutes);
app.use('/api/categorias', categoriasRoutes);

// Endpoint de verificación y estado
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    app: 'CatálogoXpress Node.js API',
    database: process.env.DB_NAME || 'catalogoxpress',
    timestamp: new Date().toISOString()
  });
});

// Endpoint de reinicialización de base de datos
app.all('/api/setup', async (req, res) => {
  try {
    const db = await getDbPool();
    const adminUser = process.env.SUPERADMIN_USER || 'superadmin';
    res.json({
      success: true,
      message: 'Base de datos CatálogoXpress verificada y sincronizada correctamente.',
      details: {
        database: process.env.DB_NAME || 'catalogoxpress',
        superadmin: adminUser
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Enrutamiento limpio para vistas del frontend (sin extensión .html)
const frontendDir = path.join(__dirname, '../frontend');
app.get('/contacto', (req, res) => res.sendFile(path.join(frontendDir, 'contacto.html')));
app.get('/carrito', (req, res) => res.sendFile(path.join(frontendDir, 'carrito.html')));
app.get('/panel/login', (req, res) => res.sendFile(path.join(frontendDir, 'panel/login.html')));
app.get('/panel/admin', (req, res) => res.sendFile(path.join(frontendDir, 'panel/admin.html')));
app.get('/panel/superadmin', (req, res) => res.sendFile(path.join(frontendDir, 'panel/superadmin.html')));
app.get('/panel/gerente', (req, res) => res.sendFile(path.join(frontendDir, 'panel/gerente.html')));
app.get('/panel/vendedor', (req, res) => res.sendFile(path.join(frontendDir, 'panel/vendedor.html')));
app.get('/panel/reportes', (req, res) => res.sendFile(path.join(frontendDir, 'panel/reportes.html')));

// Iniciar servidor y verificar base de datos
async function startServer() {
  try {
    console.log('[+] Conectando a MySQL y verificando esquemas...');
    await getDbPool();
    console.log('[✓] Base de datos y tablas listas.');

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n======================================================`);
      console.log(` 🚀 CatálogoXpress Backend en Node.js corriendo en:`);
      console.log(`    http://localhost:${PORT}`);
      console.log(`    API Base: http://localhost:${PORT}/api`);
      console.log(`======================================================\n`);
    });
  } catch (err) {
    console.error('[!] Error fatal al iniciar servidor:', err.message);
    process.exit(1);
  }
}

startServer();
