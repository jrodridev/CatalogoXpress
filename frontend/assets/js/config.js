/**
 * CatálogoXpress - Configuración Dinámica del Frontend (Vite & Node.js)
 * Inyecta colores, logo, información de negocio y permisos con Cero Parpadeo (Zero FOUC)
 */

// 1. Ejecución ultra-temprana e instantánea (síncrona al cargar el script) para eliminar el parpadeo
(function instantBootstrap() {
    try {
        const savedTheme = localStorage.getItem('catalogoxpress_theme') || 'light';
        if (savedTheme === 'dark') {
            document.documentElement.classList.add('dark-theme');
        } else {
            document.documentElement.classList.remove('dark-theme');
        }

        const cachedCfgStr = localStorage.getItem('catalogoxpress_config');
        if (cachedCfgStr) {
            const cfg = JSON.parse(cachedCfgStr);
            const root = document.documentElement;
            if (cfg.color_primario) {
                root.style.setProperty('--color-primary', cfg.color_primario);
                root.style.setProperty('--color-primary-glow', `${cfg.color_primario}66`);
            }
            if (cfg.color_secundario) {
                root.style.setProperty('--color-secondary', cfg.color_secundario);
            }
            if (cfg.color_oscuro) {
                root.style.setProperty('--color-dark', cfg.color_oscuro);
            }
            if (cfg.nombre_negocio) {
                window.businessName = cfg.nombre_negocio.trim();
            }
            if (cfg.moneda) {
                window.businessCurrency = cfg.moneda;
            }
        }
    } catch (e) {}
})();

const AppConfig = {
    // Ruta base del API Node.js (con soporte para proxy de Vite en /api)
    getApiBase() {
        return '/api';
    },

    // Petición autenticada adjuntando Bearer Token y cookies de sesión
    async authFetch(url, options = {}) {
        const token = localStorage.getItem('catalogoxpress_token');
        const headers = { ...(options.headers || {}) };

        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }

        let body = options.body;
        if (body && typeof body === 'object' && !(body instanceof FormData) && !(body instanceof URLSearchParams)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const res = await fetch(url, {
            ...options,
            headers,
            body,
            credentials: 'include'
        });

        if (res.status === 401) {
            // Token inválido o sesión expirada
            localStorage.removeItem('catalogoxpress_token');
            localStorage.removeItem('catalogoxpress_user');
            localStorage.removeItem('usuario');
            if (window.location.pathname.includes('/panel') && !window.location.pathname.includes('login')) {
                window.location.href = '/panel/login';
            }
        }

        return res;
    },

    // Cerrar sesión
    async logout() {
        try {
            await this.authFetch(`${this.getApiBase()}/auth/logout`, { method: 'POST' });
        } catch (e) {
            console.warn('Error en logout:', e);
        }
        localStorage.removeItem('catalogoxpress_token');
        localStorage.removeItem('catalogoxpress_user');
        localStorage.removeItem('usuario');
        window.location.href = '/panel/login';
    },

    // Regla 10: Sanitización dinámica de texto contra inyección XSS
    escapeHtml(str) {
        if (!str || typeof str !== 'string') return '';
        return str
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    },

    // Variables globales cargadas
    data: null,

    // Cargar y aplicar configuración visual y de negocio
    async init() {
        this.initTheme();

        // 1. Aplicación instantánea desde caché local para evitar cualquier salto visual
        try {
            const cachedCfgStr = localStorage.getItem('catalogoxpress_config');
            if (cachedCfgStr) {
                const parsed = JSON.parse(cachedCfgStr);
                this.data = parsed;
                this.applyConfig(parsed, true);
            }
        } catch (e) {}

        // 2. Sincronizar pestañas del panel desde el usuario en caché
        this.applyCachedUserPermissions();

        // 3. Sincronización asíncrona con el backend
        try {
            const apiBase = this.getApiBase();
            const res = await fetch(`${apiBase}/config`);
            const json = await res.json();

            if (json.success && json.data) {
                this.data = json.data;
                this.applyConfig(json.data, false);
            }
        } catch (err) {
            console.warn("No se pudo cargar la configuración dinámica del backend, usando valores locales.", err);
            if (!this.data) this.applyDefaults();
        }
    },

    // Aplicar permisos del usuario logueado en la navegación del panel
    applyUserPermissions(user) {
        if (!user) return;
        const role = (user.rol || '').toLowerCase();

        // 1. Mostrar nombre de usuario en header
        const nameEl = document.getElementById('current-user-name');
        if (nameEl) {
            nameEl.textContent = user.nombre || user.usuario || 'Usuario';
        }

        // 2. Actualizar badge de rol en brand box
        const badgeEl = document.getElementById('user-role-badge');
        if (badgeEl) {
            const roleLabels = {
                superadmin: 'Super Admin',
                admin: 'Administrador',
                gerente: 'Gerente',
                vendedor: 'Vendedor'
            };
            const roleBadgeClasses = {
                superadmin: 'badge-warning',
                admin: 'badge-info',
                gerente: 'badge-primary',
                vendedor: 'badge-success'
            };
            badgeEl.textContent = roleLabels[role] || user.rol || 'Panel';
            badgeEl.className = `badge ${roleBadgeClasses[role] || 'badge-info'}`;
            badgeEl.style.display = 'inline-block';
        }

        // 3. Reglas de visualización de pestañas por rol
        const tabSuperadmin = document.getElementById('tab-superadmin');
        const tabAdmin = document.getElementById('tab-admin');
        const tabGerente = document.getElementById('tab-gerente');
        const tabVendedor = document.getElementById('tab-vendedor');
        const tabReportes = document.getElementById('tab-reportes');

        if (role === 'superadmin') {
            if (tabSuperadmin) tabSuperadmin.style.display = 'inline-flex';
            if (tabAdmin) tabAdmin.style.display = 'inline-flex';
            if (tabGerente) tabGerente.style.display = 'inline-flex';
            if (tabVendedor) tabVendedor.style.display = 'inline-flex';
            if (tabReportes) tabReportes.style.display = 'inline-flex';
        } else if (role === 'admin') {
            if (tabSuperadmin) tabSuperadmin.style.display = 'none';
            if (tabAdmin) tabAdmin.style.display = 'inline-flex';
            if (tabGerente) tabGerente.style.display = 'inline-flex';
            if (tabVendedor) tabVendedor.style.display = 'inline-flex';
            if (tabReportes) tabReportes.style.display = 'inline-flex';
        } else if (role === 'gerente') {
            if (tabSuperadmin) tabSuperadmin.style.display = 'none';
            if (tabAdmin) tabAdmin.style.display = 'none';
            if (tabGerente) tabGerente.style.display = 'inline-flex';
            if (tabVendedor) tabVendedor.style.display = 'inline-flex';
            if (tabReportes) tabReportes.style.display = 'inline-flex';
        } else if (role === 'vendedor') {
            if (tabSuperadmin) tabSuperadmin.style.display = 'none';
            if (tabAdmin) tabAdmin.style.display = 'none';
            if (tabGerente) tabGerente.style.display = 'none';
            if (tabReportes) tabReportes.style.display = 'none';
            if (tabVendedor) tabVendedor.style.display = 'inline-flex';
        }
    },

    // Aplicar permisos inmediatamente desde caché
    applyCachedUserPermissions() {
        try {
            const cachedUserStr = localStorage.getItem('catalogoxpress_user') || localStorage.getItem('usuario');
            if (cachedUserStr) {
                const user = JSON.parse(cachedUserStr);
                this.applyUserPermissions(user);
            }
        } catch (e) {}
    },

    // Aplicar configuración visual en el DOM (Zero FOUC)
    applyConfig(cfg, isFromCache = false) {
        if (!cfg) return;

        // Persistir en caché local si proviene del backend
        if (!isFromCache) {
            try {
                localStorage.setItem('catalogoxpress_config', JSON.stringify(cfg));
            } catch (e) {}
        }

        const root = document.documentElement;

        // 1. Inyección de Colores CSS
        if (cfg.color_primario) {
            root.style.setProperty('--color-primary', cfg.color_primario);
            root.style.setProperty('--color-primary-glow', `${cfg.color_primario}66`);
        }
        if (cfg.color_secundario) {
            root.style.setProperty('--color-secondary', cfg.color_secundario);
        }
        if (cfg.color_oscuro) {
            root.style.setProperty('--color-dark', cfg.color_oscuro);
        }

        // 2. Nombre del Negocio y Título
        const businessName = cfg.nombre_negocio ? cfg.nombre_negocio.trim() : '';
        window.businessName = businessName;
        window.whatsappNumber = cfg.numero_whatsapp || '';
        window.businessCurrency = cfg.moneda || 'Bs';

        // Actualizar textos en la página (solo si difiere para evitar repintados innecesarios)
        if (businessName) {
            document.querySelectorAll('.dynamic-business-name').forEach(el => {
                if (el.textContent !== businessName) {
                    el.textContent = businessName;
                }
            });
            const heroHighlight = document.querySelector('.hero-title .highlight');
            if (heroHighlight && heroHighlight.textContent !== businessName) {
                heroHighlight.textContent = businessName;
            }
            if (document.title.includes('CatálogoXpress') || document.title === '') {
                document.title = `${businessName} | Catálogo & Tienda Online`;
            }
        } else {
            document.querySelectorAll('.dynamic-business-name').forEach(el => {
                if (el.textContent !== '') el.textContent = '';
            });
            const heroHighlight = document.querySelector('.hero-title .highlight');
            if (heroHighlight && heroHighlight.textContent !== 'Tu Tienda Digital') {
                heroHighlight.textContent = 'Tu Tienda Digital';
            }
        }

        // Slogan y descripción
        if (cfg.slogan && cfg.slogan.trim()) {
            document.querySelectorAll('.dynamic-slogan').forEach(el => {
                if (el.textContent !== cfg.slogan) el.textContent = cfg.slogan;
            });
        }
        if (cfg.descripcion && cfg.descripcion.trim()) {
            document.querySelectorAll('.dynamic-description').forEach(el => {
                if (el.textContent !== cfg.descripcion) el.textContent = cfg.descripcion;
            });
        }

        // 3. Logos y Favicon Dinámico
        let logoSrc = cfg.logo_url || '/assets/img/sistema/logo.svg';
        if (!logoSrc.startsWith('/') && !logoSrc.startsWith('http')) {
            logoSrc = `/${logoSrc}`;
        }
        document.querySelectorAll('.dynamic-logo').forEach(img => {
            if (img.getAttribute('src') !== logoSrc) {
                img.onerror = function() {
                    if (!this.dataset.fallbackTried) {
                        this.dataset.fallbackTried = 'true';
                        this.src = '/assets/img/sistema/logo.svg';
                    }
                };
                img.src = logoSrc;
                img.alt = `Logo ${businessName || 'CatálogoXpress'}`;
            }
        });

        // Actualizar favicon sólo si no viene de caché
        if (!isFromCache) {
            this.updateFavicon(logoSrc);
        }

        // 3b. Código QR de Pago Dinámico
        let qrSrc = cfg.qr_pago_url || '/assets/img/sistema/qr_pago.svg';
        if (!qrSrc.startsWith('/') && !qrSrc.startsWith('http')) {
            qrSrc = `/${qrSrc}`;
        }
        document.querySelectorAll('.dynamic-qr, #modal-qr-image').forEach(img => {
            img.onerror = function() {
                if (!this.dataset.fallbackTried) {
                    this.dataset.fallbackTried = 'true';
                    this.src = '/assets/img/sistema/qr_pago.svg';
                }
            };
            img.src = qrSrc;
        });

        // 4. Ubicación, Contacto y Horarios de Atención
        if (cfg.direccion) {
            document.querySelectorAll('.dynamic-address').forEach(el => {
                if (el.textContent !== cfg.direccion) el.textContent = cfg.direccion;
            });
        }
        if (cfg.telefono) {
            document.querySelectorAll('.dynamic-phone').forEach(el => {
                if (el.textContent !== cfg.telefono) el.textContent = cfg.telefono;
            });
        }
        if (cfg.numero_whatsapp) {
            const rawNumber = String(cfg.numero_whatsapp).trim();
            const cleanDigits = rawNumber.replace(/\D/g, '');

            document.querySelectorAll('.dynamic-whatsapp').forEach(el => {
                if (el.classList.contains('social-icon-btn') || el.querySelector('i')) {
                    if (el.tagName === 'A') {
                        el.href = `https://api.whatsapp.com/send?phone=${cleanDigits}`;
                    }
                    return;
                }
                el.textContent = rawNumber;
                if (el.tagName === 'A') {
                    el.href = `https://api.whatsapp.com/send?phone=${cleanDigits}`;
                }
            });

            document.querySelectorAll('.social-wa, a[title="WhatsApp"]').forEach(el => {
                if (el.tagName === 'A') {
                    el.href = `https://api.whatsapp.com/send?phone=${cleanDigits}`;
                    el.target = '_blank';
                    el.rel = 'noopener noreferrer';
                }
            });
        }

        // Redes Sociales en el Footer y Contacto
        let redes = cfg.redes;
        if (!redes && cfg.enlaces_redes) {
            try {
                redes = typeof cfg.enlaces_redes === 'string' ? JSON.parse(cfg.enlaces_redes) : cfg.enlaces_redes;
            } catch (e) {
                redes = {};
            }
        }
        if (redes) {
            document.querySelectorAll('.social-fb, a[title="Facebook"]').forEach(el => {
                if (redes.facebook && redes.facebook.trim()) {
                    el.href = redes.facebook.trim();
                    el.style.display = 'inline-flex';
                } else {
                    el.style.display = 'none';
                }
            });
            document.querySelectorAll('.social-ig, a[title="Instagram"]').forEach(el => {
                if (redes.instagram && redes.instagram.trim()) {
                    el.href = redes.instagram.trim();
                    el.style.display = 'inline-flex';
                } else {
                    el.style.display = 'none';
                }
            });
            document.querySelectorAll('.social-tk, a[title="TikTok"]').forEach(el => {
                if (redes.tiktok && redes.tiktok.trim()) {
                    el.href = redes.tiktok.trim();
                    el.style.display = 'inline-flex';
                } else {
                    el.style.display = 'none';
                }
            });
        }

        // Actualizar año actual en footers
        const currentYear = new Date().getFullYear();
        document.querySelectorAll('#current-year').forEach(el => {
            el.textContent = currentYear;
        });

        if (cfg.email_contacto) {
            document.querySelectorAll('.dynamic-email').forEach(el => {
                el.textContent = cfg.email_contacto;
                if (el.tagName === 'A') {
                    el.href = `mailto:${cfg.email_contacto}`;
                }
            });
        }

        // Horarios de Atención
        const scheduleText = cfg.horario_atencion && cfg.horario_atencion.trim()
            ? cfg.horario_atencion.trim()
            : 'Lunes a Sábado: 08:30 - 20:00';
        document.querySelectorAll('.dynamic-schedule').forEach(el => {
            el.textContent = scheduleText;
        });

        // 5. Tienda Física vs. Tienda Virtual (Visibilidad de 'Dónde Estamos' y Mapas)
        const hasPhysicalStore = cfg.tiene_tienda_fisica !== 0 && cfg.tiene_tienda_fisica !== false && cfg.tiene_tienda_fisica !== '0';
        window.hasPhysicalStore = hasPhysicalStore;

        document.querySelectorAll('.store-physical-only, #ubicacion, a[href="#ubicacion"], a[href="/#ubicacion"]').forEach(el => {
            if (!hasPhysicalStore) {
                el.style.setProperty('display', 'none', 'important');
            } else {
                el.style.display = '';
            }
        });

        document.querySelectorAll('.store-virtual-only').forEach(el => {
            if (hasPhysicalStore) {
                el.style.setProperty('display', 'none', 'important');
            } else {
                el.style.display = '';
            }
        });

        // 6. Renderizado Inteligente del Mapa Interactivo y Ubicación
        const mapContainers = document.querySelectorAll('.map-container, #google-map-embed');
        if (mapContainers.length > 0 && !isFromCache) {
            const dir = cfg.direccion ? cfg.direccion.trim() : '';
            const rawMap = cfg.ubicacion_mapa ? cfg.ubicacion_mapa.trim() : '';

            let mapsUrl = cfg.ubicacion_url ? cfg.ubicacion_url.trim() : '';
            if (mapsUrl.includes('google.com/maps/search/')) {
                const queryParam = mapsUrl.split('query=')[1];
                if (queryParam) {
                    mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${queryParam}`;
                }
            }
            if (!mapsUrl || mapsUrl === 'https://maps.google.com') {
                const m = (rawMap + ' ' + dir).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || (rawMap + ' ' + dir).match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
                if (m) {
                    mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${m[1]},${m[2]}`;
                } else if (dir.toLowerCase().includes('pacata')) {
                    mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=-17.3731523,-66.1229818`;
                } else if (dir) {
                    mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dir)}`;
                } else {
                    mapsUrl = 'https://www.google.com/maps';
                }
            }

            mapContainers.forEach(container => {
                let mapHtml = '';

                if (rawMap.includes('<iframe')) {
                    mapHtml = rawMap.replace(/<iframe\b([^>]*)>/i, '<iframe $1 style="width:100%;height:100%;min-height:360px;border:0;border-radius:14px;" allowfullscreen="" loading="lazy">');
                } else if (rawMap.startsWith('http') && (rawMap.includes('openstreetmap.org') || rawMap.includes('/embed'))) {
                    mapHtml = `<iframe src="${rawMap}" style="width:100%;height:100%;min-height:360px;border:0;border-radius:14px;" allowfullscreen="" loading="lazy"></iframe>`;
                } else if (dir) {
                    let embedSrc = '';
                    const m = (rawMap + ' ' + dir).match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || (rawMap + ' ' + dir).match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
                    if (m) {
                        const lat = parseFloat(m[1]);
                        const lon = parseFloat(m[2]);
                        const minLon = (lon - 0.015).toFixed(5);
                        const minLat = (lat - 0.010).toFixed(5);
                        const maxLon = (lon + 0.015).toFixed(5);
                        const maxLat = (lat + 0.008).toFixed(5);
                        embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${minLon}%2C${minLat}%2C${maxLon}%2C${maxLat}&layer=mapnik&marker=${lat}%2C${lon}`;
                    } else {
                        embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=-66.133%2C-17.383%2C-66.113%2C-17.363&layer=mapnik&marker=-17.3731523%2C-66.1229818`;
                    }

                    mapHtml = `
                        <div style="position:relative; width:100%; height:100%; min-height:360px; border-radius:14px; overflow:hidden; border:1px solid var(--color-glass-border); box-shadow:var(--shadow-soft);">
                            <iframe src="${embedSrc}" style="width:100%;height:100%;min-height:360px;border:0;" allowfullscreen="" loading="lazy"></iframe>
                            <div style="position:absolute; bottom:16px; left:16px; right:16px; z-index:10; background:var(--color-glass); backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px); border-radius:var(--radius-full); padding:10px 18px; border:1px solid var(--color-glass-border); box-shadow:var(--shadow-premium); display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                                <div style="display:flex; align-items:center; gap:8px;">
                                    <i class="fas fa-map-marker-alt" style="color:var(--color-primary); font-size:1.1rem;"></i>
                                    <span style="font-weight:700; color:var(--color-heading); font-size:0.9rem;">${this.escapeHtml(dir)}</span>
                                </div>
                                <a href="${mapsUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-open-google-maps" style="padding:6px 16px; font-size:0.8rem; border-radius:var(--radius-full); text-decoration:none; display:inline-flex; align-items:center; gap:6px;">
                                    <i class="fas fa-directions"></i> Cómo Llegar (Google Maps)
                                </a>
                            </div>
                        </div>
                    `;
                } else {
                    mapHtml = `
                        <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 360px; background: var(--color-card); padding: 30px; text-align: center; border-radius: var(--radius-md);">
                            <div style="width: 60px; height: 60px; border-radius: 50%; background: var(--color-primary-glow); display: flex; align-items: center; justify-content: center; margin-bottom: 14px;">
                                <i class="fas fa-map-marked-alt" style="font-size: 1.8rem; color: var(--color-primary);"></i>
                            </div>
                            <h4 style="color: var(--color-heading); font-size: 1.15rem; margin-bottom: 6px;">Ubicación de la Tienda</h4>
                            <p style="color: var(--color-text-muted); font-size: 0.9rem; max-width: 320px;">
                                Configura tu dirección física o enlace de Google Maps desde el Panel de Administración.
                            </p>
                        </div>
                    `;
                }
                container.innerHTML = mapHtml;
            });

            const mapShareBtns = document.querySelectorAll('.btn-open-google-maps');
            mapShareBtns.forEach(btn => {
                btn.href = mapsUrl;
                btn.target = "_blank";
                btn.setAttribute('rel', 'noopener noreferrer');
                btn.onclick = (e) => {
                    const targetUrl = btn.getAttribute('href') || mapsUrl;
                    if (targetUrl && targetUrl !== '#' && targetUrl !== 'https://maps.google.com') {
                        window.open(targetUrl, '_blank', 'noopener,noreferrer');
                        e.preventDefault();
                    }
                };
            });
        }

        // Evento personalizado emitido cuando la config está lista
        window.dispatchEvent(new CustomEvent('configLoaded', { detail: cfg }));
    },

    applyDefaults() {
        window.businessName = '';
        window.whatsappNumber = '';
        window.businessCurrency = 'Bs';
    },

    // Actualizar icono de pestaña (Favicon)
    updateFavicon(src) {
        if (!src) return;
        let type = 'image/svg+xml';
        const clean = src.split('?')[0].toLowerCase();
        if (clean.endsWith('.png')) type = 'image/png';
        else if (clean.endsWith('.webp')) type = 'image/webp';
        else if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) type = 'image/jpeg';
        else if (clean.endsWith('.ico')) type = 'image/x-icon';

        const existing = document.querySelector("link[rel*='icon']");
        if (existing && existing.getAttribute('href') && existing.getAttribute('href').startsWith(src)) {
            return;
        }

        document.querySelectorAll("link[rel*='icon']").forEach(el => el.remove());

        const link = document.createElement('link');
        link.rel = 'icon';
        link.type = type;
        const separator = src.includes('?') ? '&' : '?';
        link.href = `${src}${separator}v=${Date.now()}`;
        document.head.appendChild(link);
    },

    // Sincronizar icono visual del botón de tema
    syncThemeButtons(isDark) {
        document.querySelectorAll('#theme-btn, .theme-toggle-btn').forEach(btn => {
            btn.innerHTML = isDark ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
            btn.setAttribute('title', isDark ? 'Cambiar a modo día' : 'Cambiar a modo noche');
            btn.setAttribute('aria-label', isDark ? 'Modo Día' : 'Modo Noche');
        });
    },

    // Gestión del modo claro / oscuro
    initTheme() {
        const savedTheme = localStorage.getItem('catalogoxpress_theme') || 'light';
        const isDark = savedTheme === 'dark';
        if (isDark) {
            document.documentElement.classList.add('dark-theme');
        } else {
            document.documentElement.classList.remove('dark-theme');
        }

        this.syncThemeButtons(isDark);

        document.querySelectorAll('#theme-btn, .theme-toggle-btn').forEach(btn => {
            if (!btn.dataset.themeBound) {
                btn.dataset.themeBound = 'true';
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    this.toggleTheme();
                });
            }
        });
    },

    toggleTheme() {
        const isDark = document.documentElement.classList.toggle('dark-theme');
        localStorage.setItem('catalogoxpress_theme', isDark ? 'dark' : 'light');
        this.syncThemeButtons(isDark);
        return isDark;
    }
};

// Inicialización automática
document.addEventListener('DOMContentLoaded', () => {
    AppConfig.init();
});
