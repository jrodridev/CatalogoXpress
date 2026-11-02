import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  server: {
    port: 5173,
    host: '0.0.0.0',
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true
      },
      '/uploads': {
        target: 'http://localhost:3000',
        changeOrigin: true
      }
    }
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        carrito: resolve(__dirname, 'carrito.html'),
        contacto: resolve(__dirname, 'contacto.html'),
        login: resolve(__dirname, 'panel/login.html'),
        superadmin: resolve(__dirname, 'panel/superadmin.html'),
        admin: resolve(__dirname, 'panel/admin.html'),
        gerente: resolve(__dirname, 'panel/gerente.html'),
        vendedor: resolve(__dirname, 'panel/vendedor.html'),
        reportes: resolve(__dirname, 'panel/reportes.html')
      }
    }
  }
});
