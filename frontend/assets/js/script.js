/**
 * CatálogoXpress - Script Principal del Frontend
 * Control de tema, navegación responsiva y utilidades de ubicación
 */

document.addEventListener('DOMContentLoaded', () => {

    // 1. Alternador de Modo Claro / Oscuro
    const themeBtn = document.getElementById('theme-btn');
    if (themeBtn) {
        const themeIcon = themeBtn.querySelector('i');
        
        // Sincronizar ícono inicial
        const updateIcon = () => {
            const isDark = document.documentElement.classList.contains('dark-theme');
            if (themeIcon) {
                if (isDark) {
                    themeIcon.classList.remove('fa-moon');
                    themeIcon.classList.add('fa-sun');
                } else {
                    themeIcon.classList.remove('fa-sun');
                    themeIcon.classList.add('fa-moon');
                }
            }
        };

        updateIcon();

        themeBtn.addEventListener('click', () => {
            AppConfig.toggleTheme();
            updateIcon();
        });
    }

    // 2. Menú Móvil Desplegable
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.getElementById('nav-links');

    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = navLinks.classList.toggle('open');
            const icon = mobileMenuBtn.querySelector('i');
            if (icon) {
                if (isOpen) {
                    icon.classList.remove('fa-bars');
                    icon.classList.add('fa-times');
                } else {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }
            }
        });

        // Cerrar menú al hacer clic en cualquier enlace interno
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('open');
                const icon = mobileMenuBtn.querySelector('i');
                if (icon) {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }
            });
        });

        // Cerrar menú al hacer clic fuera del menú
        document.addEventListener('click', (e) => {
            if (!navLinks.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
                navLinks.classList.remove('open');
                const icon = mobileMenuBtn.querySelector('i');
                if (icon) {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }
            }
        });
    }

    // 3. Compartir Ubicación (Google Maps)
    const shareLocationBtns = document.querySelectorAll('.btn-share-location');
    shareLocationBtns.forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            const bName = window.businessName || 'CatálogoXpress';
            const locationUrl = AppConfig.data?.ubicacion_url || window.location.href;
            const address = AppConfig.data?.direccion || 'Nuestra Sucursal';

            if (navigator.share) {
                try {
                    await navigator.share({
                        title: `Ubicación de ${bName}`,
                        text: `¡Visítanos en ${bName}! Dirección: ${address}`,
                        url: locationUrl
                    });
                    if (window.showNotification) {
                        window.showNotification("¡Ubicación compartida exitosamente!", "success");
                    }
                } catch (err) {
                    // Si el usuario canceló la compartición nativa
                }
            } else {
                // Fallback: Copiar al portapapeles
                navigator.clipboard.writeText(locationUrl).then(() => {
                    if (window.showNotification) {
                        window.showNotification("¡Enlace de ubicación copiado al portapapeles!", "success");
                    }
                }).catch(() => {
                    window.open(locationUrl, '_blank');
                });
            }
        });
    });

    // 4. Actualizar año en footer
    const yearEl = document.getElementById('current-year');
    if (yearEl) {
        yearEl.textContent = new Date().getFullYear();
    }
});
