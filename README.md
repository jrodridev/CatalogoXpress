# 🚀 CatálogoXpress - Tienda Digital & Catálogo en Línea

Plataforma web moderna, rápida y modular basada en el stack:
- **Base de Datos:** MySQL / MariaDB (con auto-inicialización de esquemas y datos base).
- **Backend:** Node.js + Express (API REST segura con JWT, bcrypt y Multer).
- **Frontend:** Vite + Vanilla JS + CSS3 moderno (Glassmorphism, modo claro/oscuro, diseño adaptativo).

---

## 🌟 Características Principales

- **Estructura Limpia en Dos Carpetas:**
  - `backend/`: API REST en Node.js, conexión MySQL, autenticación JWT, subida segura de imágenes y sembrado automático.
  - `frontend/`: Aplicación Vite con catálogo reactivo, carrito de compras con checkout a WhatsApp, modal de cobro QR y paneles de administración por rol.
- **Doble Archivo de Entorno (`.env`):**
  - `backend/.env`: Configuración del puerto, credenciales MySQL, JWT Secret y usuario Superadmin inicial.
  - `frontend/.env`: URL base de la API (`/api` vía proxy de Vite) y parámetros de la interfaz.
- **Auto-Reconstrucción de Base de Datos:**
  - Al iniciar el backend (`npm run dev` o `npm start`), el sistema comprueba la base de datos `catalogoxpress_db`, crea todas las tablas (`usuarios`, `configuracion`, `productos`, `ventas`) y siembra los registros base y productos de demostración si la base de datos está vacía.
- **Superadmin Seguro sin Contraseñas en Código:**
  - Credenciales iniciales configurables en `backend/.env` (`SUPERADMIN_USER` y `SUPERADMIN_PASS`).
  - Cada usuario puede actualizar su nombre, usuario y cambiar su contraseña desde el módulo modal **"Mi Perfil & Seguridad"**.
- **Gestión de Ubicación & Google Maps:**
  - El panel de administración permite incrustar un mapa `iframe` de Google Maps y enlazar la ubicación directa para compartir a los clientes.
- **Flujo de Cobro con QR para Vendedores:**
  - Modal a pantalla completa responsive con el código QR del negocio y datos bancarios para transferencias inmediatas.
- **Descuento Automático de Stock:**
  - Registro de ventas con transacción atómica que descuenta el inventario automáticamente. Al llegar a 0, el producto pasa al estado **Agotado** en el catálogo público.
- **Checkout Directo a WhatsApp:**
  - Carrito de compras que genera un mensaje detallado con lista de productos, subtotales, dirección de entrega y total a pagar.

---

## 📁 Estructura del Proyecto

```plaintext
CatálogoXpress/
├── backend/                       # Servidor API Node.js + Express + MySQL
│   ├── .env                       # Variables de entorno activas
│   ├── .env.example               # Plantilla de configuración
│   ├── package.json               # Dependencias (express, mysql2, bcryptjs, jsonwebtoken, multer...)
│   ├── server.js                  # Punto de entrada principal y levantamiento de Express
│   ├── setup.js                   # Script de verificación CLI de base de datos
│   ├── uploads/                   # Directorio de almacenamiento para logos, QR y fotos
│   │   ├── productos/
│   │   └── sistema/
│   └── src/
│       ├── config/
│       │   └── db.js              # Pool MySQL y auto-inicialización de tablas y semillas
│       ├── middlewares/
│       │   └── auth.js            # Validación de JWT y verificación de roles
│       └── routes/
│           ├── auth.js            # Login, logout y validar-sesion
│           ├── config.js          # Configuración del negocio, colores y Google Maps
│           ├── dashboard.js       # Métricas y KPIs en tiempo real
│           ├── perfil.js          # Actualización de usuario y cambio de contraseña
│           ├── productos.js       # CRUD de catálogo y ajuste rápido de stock
│           ├── subir_imagen.js    # Subida segura de imágenes con Multer
│           ├── usuarios.js        # Gestión de staff para Superadmin y Admin
│           └── ventas.js          # Registro de ventas con decremento de stock
│
├── frontend/                      # Aplicación Web cliente y paneles con Vite
│   ├── .env                       # Variables de entorno activas
│   ├── .env.example               # Plantilla de variables Vite
│   ├── package.json               # Dependencias y scripts de Vite
│   ├── vite.config.js             # Configuración del servidor de desarrollo y proxy /api
│   ├── index.html                 # Catálogo público interactivo
│   ├── carrito.html               # Carrito de compras con checkout a WhatsApp
│   ├── contacto.html              # Información de contacto y mapa Google Maps
│   ├── assets/
│   │   ├── css/                   # Estilos CSS puros con Glassmorphism y temas
│   │   ├── img/                   # Recursos gráficos base (logo, qr por defecto)
│   │   └── js/
│   │       ├── config.js          # Inyección dinámica de configuración y authFetch
│   │       ├── catalog.js         # Filtrado reactivo, buscador y tarjetas de producto
│   │       ├── cart.js            # Persistencia de carrito y armado de mensaje WhatsApp
│   │       ├── profile.js         # Modal universal de cambio de perfil y contraseña
│   │       └── notification.js    # Notificaciones flotantes
│   └── panel/
│       ├── login.html             # Acceso unificado al sistema
│       ├── superadmin.html        # Gestión completa de usuarios y base de datos
│       ├── admin.html             # Apariencia, colores, logos, redes y Google Maps
│       ├── gerente.html           # Control de inventario, stock y tiempos de entrega
│       └── vendedor.html          # Punto de venta y modal de cobro con código QR
│
└── README.md                      # Esta documentación
```

---

## 👥 Roles de Usuario y Accesos

| Rol | Panel Asociado | Funciones Principales |
|---|---|---|
| **Superadmin** | `panel/superadmin.html` | CRUD total de usuarios (Admin, Gerente, Vendedor), métricas globales y verificación del sistema. |
| **Admin** | `panel/admin.html` | Personalización visual (colores primario, secundario y oscuro), logos, QR de cobro, Google Maps y datos del negocio. |
| **Gerente** | `panel/gerente.html` | Gestión de inventario, adición de productos, control de stock (+1/-1), categorías y tiempo de entrega. |
| **Vendedor** | `panel/vendedor.html` | Registro de ventas por mostrador, descuento automático de stock y cobro interactivo con QR. |

---

## 🐧 Guía de Instalación y Ejecución en Linux Fedora

### 1. Requisitos Previos

En Fedora Linux puedes verificar e iniciar MariaDB/MySQL con:

```bash
# 1. Instalar MariaDB (o MySQL) si aún no lo tienes
sudo dnf install -y mariadb-server

# 2. Iniciar y habilitar el servicio de MariaDB
sudo systemctl enable --now mariadb

# 3. (Opcional) Asegurar la instalación de MySQL/MariaDB
sudo mariadb-secure-installation
```

> **Nota:** Node.js v20+ o v22+ ya se encuentra disponible en Fedora. Puedes comprobarlo ejecutando `node -v` y `npm -v`.

---

### 2. Configuración del Backend

1. Entra a la carpeta `backend`:
   ```bash
   cd /home/ainzbel-rx-d/Proyectos/CatálogoXpress/backend
   ```

2. Verifica o edita el archivo `.env`:
   ```bash
   cp .env.example .env
   ```
   Asegúrate de que los datos de conexión a MySQL coincidan con tu servidor local:
   ```env
   PORT=3001
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=catalogoxpress_db
   DB_USER=root
   DB_PASS=tu_contraseña_si_tiene
   SUPERADMIN_USER=superadmin
   SUPERADMIN_PASS=hola mundo c++
   JWT_SECRET=super_secret_catalogoxpress_jwt_2026_xyz
   ```

3. Instala las dependencias del backend:
   ```bash
   npm install
   ```

4. Inicia el servidor backend:
   ```bash
   npm run dev
   ```
   *(El backend creará automáticamente la base de datos `catalogoxpress_db`, las tablas y el usuario superadmin en su primer arranque)*.

---

### 3. Configuración del Frontend

1. En una nueva terminal, entra a la carpeta `frontend`:
   ```bash
   cd /home/ainzbel-rx-d/Proyectos/CatálogoXpress/frontend
   ```

2. Verifica o crea el archivo `.env`:
   ```bash
   cp .env.example .env
   ```
   Contenido de `frontend/.env`:
   ```env
   VITE_API_URL=/api
   VITE_APP_NAME=CatálogoXpress
   VITE_DEFAULT_THEME=light
   ```

3. Instala las dependencias de Vite:
   ```bash
   npm install
   ```

4. Inicia el servidor de desarrollo de Vite:
   ```bash
   npm run dev
   ```

---

## 🌐 Direcciones de Acceso Local

Con ambos servidores en ejecución:

| Vista | URL en el Navegador |
|---|---|
| **Catálogo Público** | `http://localhost:5173/` |
| **Carrito & Checkout WhatsApp** | `http://localhost:5173/carrito.html` |
| **Contacto & Ubicación** | `http://localhost:5173/contacto.html` |
| **Login al Sistema** | `http://localhost:5173/panel/login.html` |
| **Panel Superadmin** | `http://localhost:5173/panel/superadmin.html` |
| **Panel Admin** | `http://localhost:5173/panel/admin.html` |
| **Panel Gerente** | `http://localhost:5173/panel/gerente.html` |
| **Panel Vendedor** | `http://localhost:5173/panel/vendedor.html` |
| **API Backend Directa** | `http://localhost:3001/api/health` |

---

## 🔐 Credenciales Predeterminadas Iniciales

- **Usuario:** `superadmin`
- **Contraseña:** `hola mundo c++` *(definida en `backend/.env`)*

> Una vez ingresado, puedes cambiar inmediatamente la contraseña desde la esquina superior derecha haciendo clic en el badge de tu perfil (**"Mi Perfil & Seguridad"**).

---

## 🛡️ Seguridad Implementada

1. **Autenticación con JWT:** Tokens firmados con tiempo de expiración y transmitidos mediante cabecera HTTP `Authorization: Bearer <token>`.
2. **Cifrado Bcrypt:** Todas las contraseñas se almacenan con salt y hashing de 10 rondas; ninguna contraseña se guarda en texto claro.
3. **Validación de Subidas:** Multer valida tipos MIME permitidos (`image/jpeg`, `image/png`, `image/webp`, `image/svg+xml`) y renombra los archivos con hashes criptográficos pseudoaleatorios únicos.
4. **Proxy Seguro en Desarrollo:** Vite redirige `/api` y `/uploads` al puerto 3001 en segundo plano, evitando problemas de CORS y asegurando compatibilidad total tanto en desarrollo como en producción.
