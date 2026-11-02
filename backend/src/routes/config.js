const express = require('express');
const router = express.Router();
const { getDbPool } = require('../config/db');
const { authenticate, requireRole } = require('../middlewares/auth');

// GET /api/config (Público)
router.get('/', async (req, res) => {
  try {
    const db = await getDbPool();
    const [rows] = await db.query('SELECT * FROM configuracion WHERE id = 1 LIMIT 1');

    if (rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Configuración no encontrada.' });
    }

    const config = rows[0];
    try {
      config.redes = config.enlaces_redes ? JSON.parse(config.enlaces_redes) : {};
    } catch (e) {
      config.redes = {};
    }

    res.json({ success: true, data: config });
  } catch (err) {
    console.error('Error al obtener config:', err);
    res.status(500).json({ success: false, error: 'Error al obtener la configuración.' });
  }
});

// PUT /api/config (Solo Superadmin y Admin)
router.put('/', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  const input = req.body;

  try {
    const db = await getDbPool();
    const [currRows] = await db.query('SELECT * FROM configuracion WHERE id = 1 LIMIT 1');
    const curr = currRows[0] || {};

    const nombreNegocio  = input.nombre_negocio !== undefined ? input.nombre_negocio.trim() : (curr.nombre_negocio || '');
    const slogan         = input.slogan !== undefined ? input.slogan.trim() : (curr.slogan || '');
    const descripcion    = input.descripcion !== undefined ? input.descripcion.trim() : (curr.descripcion || '');
    const direccion      = input.direccion !== undefined ? input.direccion.trim() : (curr.direccion || '');
    const telefono       = input.telefono !== undefined ? input.telefono.trim() : (curr.telefono || '');
    const numeroWhatsapp = input.numero_whatsapp !== undefined ? input.numero_whatsapp.replace(/[^0-9]/g, '') : (curr.numero_whatsapp || '');
    const emailContacto  = input.email_contacto !== undefined ? input.email_contacto.trim() : (curr.email_contacto || '');

    // Ubicación Google Maps
    const ubicacionMapa  = input.ubicacion_mapa !== undefined ? input.ubicacion_mapa.trim() : (curr.ubicacion_mapa || '');
    const ubicacionUrl   = input.ubicacion_url !== undefined ? input.ubicacion_url.trim() : (curr.ubicacion_url || '');

    // Colores
    const colorPrimario   = input.color_primario || curr.color_primario || '#2563EB';
    const colorSecundario = input.color_secundario || curr.color_secundario || '#06B6D4';
    const colorOscuro     = input.color_oscuro || curr.color_oscuro || '#0F172A';

    // Horario de Atención
    const horarioAtencion = input.horario_atencion !== undefined ? input.horario_atencion.trim() : (curr.horario_atencion || '');

    // Imágenes (Garantizar rutas raíz absolutas para evitar errores 404 en subrutas)
    let logoUrl = input.logo_url || curr.logo_url || '/assets/img/sistema/logo.svg';
    if (!logoUrl.startsWith('/') && !logoUrl.startsWith('http')) {
      logoUrl = '/' + logoUrl;
    }
    let qrPagoUrl = input.qr_pago_url || curr.qr_pago_url || '/assets/img/sistema/qr_pago.svg';
    if (!qrPagoUrl.startsWith('/') && !qrPagoUrl.startsWith('http')) {
      qrPagoUrl = '/' + qrPagoUrl;
    }
    const moneda    = input.moneda || curr.moneda || 'Bs';

    let enlacesRedes = curr.enlaces_redes || '{}';
    if (input.enlaces_redes) {
      enlacesRedes = typeof input.enlaces_redes === 'object' 
        ? JSON.stringify(input.enlaces_redes) 
        : input.enlaces_redes;
    }

    // Tienda Física vs Tienda Virtual
    const tieneTiendaFisica = input.tiene_tienda_fisica !== undefined
      ? (input.tiene_tienda_fisica === 1 || input.tiene_tienda_fisica === true || input.tiene_tienda_fisica === '1' ? 1 : 0)
      : (curr.tiene_tienda_fisica !== undefined ? curr.tiene_tienda_fisica : 1);

    await db.query(`
      UPDATE configuracion SET
        nombre_negocio = ?,
        slogan = ?,
        descripcion = ?,
        direccion = ?,
        telefono = ?,
        numero_whatsapp = ?,
        email_contacto = ?,
        ubicacion_mapa = ?,
        ubicacion_url = ?,
        color_primario = ?,
        color_secundario = ?,
        color_oscuro = ?,
        logo_url = ?,
        qr_pago_url = ?,
        enlaces_redes = ?,
        moneda = ?,
        horario_atencion = ?,
        tiene_tienda_fisica = ?
      WHERE id = 1
    `, [
      nombreNegocio, slogan, descripcion, direccion, telefono, numeroWhatsapp,
      emailContacto, ubicacionMapa, ubicacionUrl, colorPrimario, colorSecundario,
      colorOscuro, logoUrl, qrPagoUrl, enlacesRedes, moneda, horarioAtencion,
      tieneTiendaFisica
    ]);

    res.json({
      success: true,
      message: 'Configuración actualizada exitosamente.'
    });

  } catch (err) {
    console.error('Error al actualizar config:', err);
    res.status(500).json({ success: false, error: 'Error al actualizar configuración.' });
  }
});

// POST compatible como alias de PUT
router.post('/', authenticate, requireRole(['superadmin', 'admin']), async (req, res) => {
  return router.handle({ ...req, method: 'PUT' }, res);
});

module.exports = router;
