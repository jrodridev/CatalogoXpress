const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { authenticate, requireRole } = require('../middlewares/auth');

// Configuración de almacenamiento Multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const tipo = (req.query.tipo || req.body.tipo || 'productos').toLowerCase();
    const folder = tipo === 'sistema' ? 'sistema' : 'productos';
    const uploadPath = path.join(__dirname, '../../uploads', folder);

    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }

    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const mimeExtMap = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/svg+xml': '.svg'
    };
    let ext = mimeExtMap[file.mimetype] || path.extname(file.originalname).toLowerCase() || '.png';
    const randomName = `img_${crypto.randomBytes(16).toString('hex')}${ext}`;
    cb(null, randomName);
  }
});

// Filtro estricto de tipos MIME permitidos
const fileFilter = (req, file, cb) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Formato no permitido. Solo se aceptan JPG, PNG, WEBP o SVG.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB máximo
});

// POST /api/subir-imagen
router.post('/', authenticate, requireRole(['superadmin', 'admin', 'gerente']), (req, res) => {
  upload.single('imagen')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No se ha subido ningún archivo en el campo "imagen".' });
    }

    const folder = (req.query.tipo || req.body.tipo || 'productos').toLowerCase() === 'sistema' ? 'sistema' : 'productos';
    const targetDir = path.join(__dirname, '../../uploads', folder);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const currentFilePath = path.join(req.file.destination, req.file.filename);
    const targetFilePath = path.join(targetDir, req.file.filename);
    if (currentFilePath !== targetFilePath && fs.existsSync(currentFilePath)) {
      try {
        fs.copyFileSync(currentFilePath, targetFilePath);
      } catch (e) {
        console.error('Error al sincronizar archivo en destino:', e);
      }
    }

    const relativeUrl = `uploads/${folder}/${req.file.filename}`;

    res.json({
      success: true,
      message: 'Imagen subida correctamente con cifrado de nombre seguro.',
      fileName: req.file.filename,
      url: relativeUrl
    });
  });
});

module.exports = router;
