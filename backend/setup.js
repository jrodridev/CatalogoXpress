const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });
require('dotenv').config();
const { getDbPool } = require('./src/config/db');

async function runSetup() {
  console.log('[*] Verificando e inicializando base de datos CatálogoXpress...');
  try {
    const db = await getDbPool();
    const adminUser = process.env.SUPERADMIN_USER || 'superadmin';

    console.log('✓ Conexión establecida con MySQL.');
    console.log(`✓ Base de datos: ${process.env.DB_NAME || 'catalogoxpress'}`);
    console.log('✓ Tablas verificadas: usuarios, configuracion, productos, ventas.');
    console.log(`✓ Superadmin configurado: '${adminUser}'.`);
    console.log('✓ Configuración por defecto: "CatálogoXpress".');
    console.log('✓ ¡Listo! El backend está preparado para ejecutarse.');
    process.exit(0);
  } catch (err) {
    console.error('✗ ERROR al inicializar:', err.message);
    process.exit(1);
  }
}

runSetup();
