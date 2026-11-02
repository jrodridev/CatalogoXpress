const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

let pool = null;

// Función auxiliar para verificar si una columna existe en una tabla
async function columnExists(db, tableName, columnName) {
  try {
    const [rows] = await db.query(
      `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
      [tableName, columnName]
    );
    return rows.length > 0;
  } catch (e) {
    return false;
  }
}

// Función auxiliar para verificar si una tabla existe
async function tableExists(db, tableName) {
  try {
    const [rows] = await db.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
      [tableName]
    );
    return rows.length > 0;
  } catch (e) {
    return false;
  }
}

// Añade una columna si no existe todavía
async function ensureColumnExists(db, tableName, columnName, columnDefinition) {
  const exists = await columnExists(db, tableName, columnName);
  if (!exists) {
    try {
      await db.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${columnDefinition}`);
      console.log(`[DB] Columna '${columnName}' incorporada a la tabla '${tableName}'.`);
    } catch (err) {
      console.warn(`[DB] Advertencia al agregar columna '${columnName}' a '${tableName}':`, err.message);
    }
  }
}

// Modifica una columna existente para relajar restricciones o compatibilidad
async function relaxColumn(db, tableName, columnName, newDefinition) {
  const exists = await columnExists(db, tableName, columnName);
  if (exists) {
    try {
      await db.query(`ALTER TABLE \`${tableName}\` MODIFY COLUMN \`${columnName}\` ${newDefinition}`);
    } catch (err) {
      // Ignorar si hay conflicto de llaves o restricciones menores
    }
  }
}

async function getDbPool() {
  if (pool) return pool;

  const host = process.env.DB_HOST || '127.0.0.1';
  const port = parseInt(process.env.DB_PORT || '3306', 10);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASS || process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'catalogoxpress';

  try {
    // 1. Conectar a MySQL sin base de datos para asegurar que existe
    const rootConn = await mysql.createConnection({ host, port, user, password });
    await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await rootConn.end();

    // 2. Crear pool conectado a la base de datos
    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: 'utf8mb4'
    });

    // 3. Inicializar esquemas y datos base automáticamente con soporte para bases de datos existentes
    await autoInitDatabase(pool);

    return pool;
  } catch (err) {
    console.error('Error al conectar con MySQL:', err.message);
    throw err;
  }
}

async function autoInitDatabase(db) {
  // 1. Tabla Usuarios
  await db.query(`
    CREATE TABLE IF NOT EXISTS \`usuarios\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`nombre\` VARCHAR(100) NOT NULL,
      \`usuario\` VARCHAR(50) NOT NULL UNIQUE,
      \`password_hash\` VARCHAR(255) NOT NULL,
      \`rol\` ENUM('superadmin', 'admin', 'gerente', 'vendedor') NOT NULL DEFAULT 'vendedor',
      \`estado\` ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo',
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumnExists(db, 'configuracion', 'horario_atencion', 'VARCHAR(255) NULL DEFAULT ""');

  // Reconciliar columnas si la tabla ya existía (por ejemplo en JAITECH)
  await ensureColumnExists(db, 'usuarios', 'nombre', 'VARCHAR(150) NULL');
  await ensureColumnExists(db, 'usuarios', 'usuario', 'VARCHAR(50) NULL');
  await ensureColumnExists(db, 'usuarios', 'rol', "ENUM('superadmin', 'admin', 'gerente', 'vendedor') NOT NULL DEFAULT 'vendedor'");
  await ensureColumnExists(db, 'usuarios', 'estado', "ENUM('activo', 'inactivo') NOT NULL DEFAULT 'activo'");
  await ensureColumnExists(db, 'usuarios', 'created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP');
  await ensureColumnExists(db, 'usuarios', 'updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');

  // Flexibilizar campos de esquemas externos
  await relaxColumn(db, 'usuarios', 'rol_id', 'INT NULL DEFAULT 1');
  await relaxColumn(db, 'usuarios', 'nombre_completo', 'VARCHAR(150) NULL DEFAULT ""');
  await relaxColumn(db, 'usuarios', 'username', 'VARCHAR(50) NULL DEFAULT NULL');
  await relaxColumn(db, 'usuarios', 'email', 'VARCHAR(100) NULL DEFAULT NULL');

  // Sincronizar campos de usuarios existentes si vienen de JAITECH
  const hasUsername = await columnExists(db, 'usuarios', 'username');
  if (hasUsername) {
    await db.query(`
      UPDATE usuarios 
      SET usuario = username 
      WHERE (usuario IS NULL OR usuario = '') AND username IS NOT NULL
    `);
  }
  const hasNombreCompleto = await columnExists(db, 'usuarios', 'nombre_completo');
  if (hasNombreCompleto) {
    await db.query(`
      UPDATE usuarios 
      SET nombre = nombre_completo 
      WHERE (nombre IS NULL OR nombre = '') AND nombre_completo IS NOT NULL
    `);
  }
  const hasActivo = await columnExists(db, 'usuarios', 'activo');
  if (hasActivo) {
    await db.query(`
      UPDATE usuarios 
      SET estado = IF(activo = 1, 'activo', 'inactivo') 
      WHERE estado IS NULL
    `);
  }
  const hasRolId = await columnExists(db, 'usuarios', 'rol_id');
  if (hasRolId) {
    await db.query(`
      UPDATE usuarios 
      SET rol = 'superadmin' 
      WHERE rol_id = 1 AND (rol IS NULL OR rol = 'vendedor')
    `);
  }

  // 2. Tabla Configuración (Solo 1 registro ID=1)
  await db.query(`
    CREATE TABLE IF NOT EXISTS \`configuracion\` (
      \`id\` INT PRIMARY KEY,
      \`nombre_negocio\` VARCHAR(150) NOT NULL DEFAULT '',
      \`slogan\` VARCHAR(255) DEFAULT '',
      \`descripcion\` TEXT DEFAULT NULL,
      \`direccion\` VARCHAR(255) DEFAULT '',
      \`telefono\` VARCHAR(50) DEFAULT '',
      \`numero_whatsapp\` VARCHAR(50) NOT NULL DEFAULT '',
      \`email_contacto\` VARCHAR(100) DEFAULT '',
      \`ubicacion_mapa\` TEXT DEFAULT NULL,
      \`ubicacion_url\` TEXT DEFAULT NULL,
      \`logo_url\` VARCHAR(255) DEFAULT '/assets/img/sistema/logo.svg',
      \`qr_pago_url\` VARCHAR(255) DEFAULT '/assets/img/sistema/qr_pago.svg',
      \`color_primario\` VARCHAR(20) NOT NULL DEFAULT '#2563eb',
      \`color_secundario\` VARCHAR(20) NOT NULL DEFAULT '#f59e0b',
      \`color_oscuro\` VARCHAR(20) NOT NULL DEFAULT '#0f172a',
      \`enlaces_redes\` TEXT DEFAULT NULL,
      \`moneda\` VARCHAR(10) NOT NULL DEFAULT 'Bs',
      \`horario_atencion\` VARCHAR(255) DEFAULT '',
      \`tiene_tienda_fisica\` TINYINT(1) NOT NULL DEFAULT 1,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumnExists(db, 'configuracion', 'tiene_tienda_fisica', 'TINYINT(1) NOT NULL DEFAULT 1');

  // 3. Tabla Productos
  await db.query(`
    CREATE TABLE IF NOT EXISTS \`productos\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`nombre\` VARCHAR(150) NOT NULL,
      \`descripcion\` TEXT DEFAULT NULL,
      \`categoria\` VARCHAR(60) NOT NULL DEFAULT 'General',
      \`precio\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      \`imagen_url\` VARCHAR(255) DEFAULT NULL,
      \`stock\` INT NOT NULL DEFAULT 0,
      \`tiempo_entrega\` VARCHAR(50) DEFAULT '',
      \`estado\` ENUM('Activo', 'Inactivo') NOT NULL DEFAULT 'Activo',
      \`destacado\` TINYINT(1) NOT NULL DEFAULT 0,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Reconciliar columnas de productos si la tabla ya existía
  await ensureColumnExists(db, 'productos', 'nombre', 'VARCHAR(150) NULL');
  await ensureColumnExists(db, 'productos', 'descripcion', 'TEXT NULL');
  await ensureColumnExists(db, 'productos', 'categoria', "VARCHAR(60) NOT NULL DEFAULT 'General'");
  await ensureColumnExists(db, 'productos', 'precio', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await ensureColumnExists(db, 'productos', 'imagen_url', 'VARCHAR(255) NULL');
  await ensureColumnExists(db, 'productos', 'stock', 'INT NOT NULL DEFAULT 0');
  await ensureColumnExists(db, 'productos', 'tiempo_entrega', "VARCHAR(50) DEFAULT ''");
  await ensureColumnExists(db, 'productos', 'estado', "ENUM('Activo', 'Inactivo') NOT NULL DEFAULT 'Activo'");
  await ensureColumnExists(db, 'productos', 'destacado', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumnExists(db, 'productos', 'created_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP');
  await ensureColumnExists(db, 'productos', 'updated_at', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');

  // Flexibilizar campos de esquemas externos
  await relaxColumn(db, 'productos', 'codigo_item', 'VARCHAR(60) NULL DEFAULT NULL');
  await relaxColumn(db, 'productos', 'linea_producto_id', 'BIGINT NULL DEFAULT NULL');

  // Regla 7: Índices para búsquedas frecuentes y rendimiento
  try { await db.query('ALTER TABLE productos ADD INDEX idx_categoria (categoria)'); } catch (_) {}
  try { await db.query('ALTER TABLE productos ADD INDEX idx_estado (estado)'); } catch (_) {}

  // 3b. Tabla Categorías para administración directa
  await db.query(`
    CREATE TABLE IF NOT EXISTS \`categorias\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`nombre\` VARCHAR(60) NOT NULL UNIQUE,
      \`created_at\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  try {
    await db.query(`
      INSERT IGNORE INTO \`categorias\` (\`nombre\`)
      SELECT DISTINCT \`categoria\` FROM \`productos\`
      WHERE \`categoria\` IS NOT NULL AND TRIM(\`categoria\`) != ''
    `);
  } catch (_) {}

  // 4. Tabla Ventas
  await db.query(`
    CREATE TABLE IF NOT EXISTS \`ventas\` (
      \`id\` INT AUTO_INCREMENT PRIMARY KEY,
      \`producto_id\` INT DEFAULT NULL,
      \`producto_nombre\` VARCHAR(150) DEFAULT NULL,
      \`detalle_productos\` TEXT DEFAULT NULL,
      \`cantidad\` INT NOT NULL DEFAULT 1,
      \`total\` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
      \`vendedor_id\` INT DEFAULT NULL,
      \`vendedor_nombre\` VARCHAR(100) DEFAULT 'Vendedor Mostrador',
      \`metodo_pago\` VARCHAR(50) NOT NULL DEFAULT 'QR / Transferencia',
      \`cliente_nombre\` VARCHAR(100) DEFAULT NULL,
      \`notas\` TEXT DEFAULT NULL,
      \`estado\` VARCHAR(50) NOT NULL DEFAULT 'completada',
      \`fecha\` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_vendedor (\`vendedor_id\`),
      INDEX idx_fecha (\`fecha\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Reconciliar columnas de ventas
  await ensureColumnExists(db, 'ventas', 'producto_id', 'INT DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'producto_nombre', 'VARCHAR(150) DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'detalle_productos', 'TEXT DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'cantidad', 'INT NOT NULL DEFAULT 1');
  await ensureColumnExists(db, 'ventas', 'total', 'DECIMAL(10,2) NOT NULL DEFAULT 0.00');
  await ensureColumnExists(db, 'ventas', 'vendedor_id', 'INT DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'vendedor_nombre', "VARCHAR(100) DEFAULT 'Vendedor Mostrador'");
  await ensureColumnExists(db, 'ventas', 'metodo_pago', "VARCHAR(50) NOT NULL DEFAULT 'QR / Transferencia'");
  await ensureColumnExists(db, 'ventas', 'cliente_nombre', 'VARCHAR(100) DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'notas', 'TEXT DEFAULT NULL');
  await ensureColumnExists(db, 'ventas', 'fecha', 'TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP');

  // Flexibilizar campos de ventas para compatibilidad con esquemas externos
  await relaxColumn(db, 'ventas', 'codigo_venta', 'VARCHAR(30) NULL DEFAULT NULL');
  await relaxColumn(db, 'ventas', 'usuario_id', 'INT NULL DEFAULT 1');
  await relaxColumn(db, 'ventas', 'fecha_venta', 'DATETIME NULL DEFAULT CURRENT_TIMESTAMP');
  await relaxColumn(db, 'ventas', 'estado', "VARCHAR(50) NOT NULL DEFAULT 'completada'");

  // 5. Sembrar Superadmin si no existe
  const adminUser = process.env.SUPERADMIN_USER || 'superadmin';
  const adminPass = process.env.SUPERADMIN_PASS || 'hola mundo c++';

  // Buscar superadmin existente
  let sqlCheckUser = 'SELECT id FROM usuarios WHERE usuario = ?';
  const checkParams = [adminUser];
  if (hasUsername) {
    sqlCheckUser += ' OR username = ?';
    checkParams.push(adminUser);
  }
  sqlCheckUser += ' LIMIT 1';

  const [existingUser] = await db.query(sqlCheckUser, checkParams);
  if (existingUser.length === 0) {
    const passwordHash = bcrypt.hashSync(adminPass, 10);
    if (hasUsername && hasNombreCompleto) {
      await db.query(
        `INSERT INTO usuarios 
          (nombre, usuario, username, nombre_completo, email, rol_id, password_hash, rol, estado) 
         VALUES (?, ?, ?, ?, ?, 1, ?, 'superadmin', 'activo')`,
        ['Super Administrador', adminUser, adminUser, 'Super Administrador', `${adminUser}@jaitech.bo`, passwordHash]
      );
    } else {
      await db.query(
        'INSERT INTO usuarios (nombre, usuario, password_hash, rol, estado) VALUES (?, ?, ?, ?, ?)',
        ['Super Administrador', adminUser, passwordHash, 'superadmin', 'activo']
      );
    }
    console.log(`[DB] Superadmin inicial creado: usuario='${adminUser}'`);
  }

  // 6. Sembrar Configuración ID=1 si no existe (todo en blanco y vacío por defecto)
  const [existingConfig] = await db.query('SELECT id FROM configuracion WHERE id = 1 LIMIT 1');
  if (existingConfig.length === 0) {
    await db.query(`
      INSERT INTO configuracion (
        id, nombre_negocio, slogan, descripcion, direccion, telefono, numero_whatsapp,
        email_contacto, ubicacion_mapa, ubicacion_url, logo_url, qr_pago_url,
        color_primario, color_secundario, color_oscuro, enlaces_redes, moneda
      ) VALUES (
        1, '', '', '', '', '', '',
        '', '', '', 'assets/img/sistema/logo.svg', 'assets/img/sistema/qr_pago.svg',
        '#2563eb', '#06b6d4', '#0f172a', '{}', 'Bs'
      )
    `);
    console.log('[DB] Configuración base inicializada en blanco (vacía).');
  }

  // Catálogo en blanco (sin productos precargados por defecto)
  console.log('[DB] Catálogo listo en blanco (sin productos precargados).');
}

module.exports = { getDbPool, autoInitDatabase };
