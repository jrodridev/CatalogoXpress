/**
 * CatálogoXpress - Módulo de Gestión de Perfil y Cambio Seguro de Contraseña
 * Permite a cualquier usuario logueado (Superadmin, Admin, Gerente, Vendedor)
 * actualizar su información personal y cambiar su contraseña de manera segura.
 */

const ProfileManager = {
    modalId: 'profile-security-modal',

    init() {
        this.injectModal();
        this.bindUserBadge();
    },

    bindUserBadge() {
        document.querySelectorAll('.user-badge-role').forEach(badge => {
            badge.style.cursor = 'pointer';
            badge.title = 'Haz clic para ver y editar tu Perfil o cambiar Contraseña';
            badge.addEventListener('click', () => this.openModal());
        });
    },

    injectModal() {
        if (document.getElementById(this.modalId)) return;

        const modalHtml = `
        <div class="modal-overlay" id="${this.modalId}">
            <div class="generic-modal-content" style="max-width: 500px;">
                <button class="modal-close-btn" onclick="ProfileManager.closeModal()"><i class="fas fa-times"></i></button>
                <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 20px;">
                    <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(240,163,168,0.2); color: var(--color-primary); display: flex; align-items: center; justify-content: center; font-size: 1.3rem;">
                        <i class="fas fa-user-shield"></i>
                    </div>
                    <div>
                        <h2 style="font-size: 1.35rem; line-height: 1.2;">Mi Perfil &amp; Seguridad</h2>
                        <small style="color: var(--color-text-muted);">Actualiza tus datos o cambia tu contraseña</small>
                    </div>
                </div>

                <form id="profile-update-form" onsubmit="ProfileManager.handleSubmit(event)">
                    <div class="form-group">
                        <label class="form-label" for="profile-nombre">Nombre Completo *</label>
                        <input type="text" id="profile-nombre" class="form-control" required placeholder="Tu Nombre">
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="profile-usuario">Nombre de Usuario *</label>
                        <input type="text" id="profile-usuario" class="form-control" required placeholder="usuario">
                    </div>

                    <div style="border-top: 1px dashed var(--color-glass-border); margin: 20px 0 16px; padding-top: 16px;">
                        <span style="font-weight: 700; font-size: 0.95rem; color: var(--color-heading); display: block; margin-bottom: 6px;">
                            <i class="fas fa-key"></i> Cambiar Contraseña (Opcional)
                        </span>
                        <small style="color: var(--color-text-muted); display: block; margin-bottom: 14px;">
                            Deja estos campos vacíos si solo deseas actualizar tu nombre o usuario.
                        </small>
                    </div>

                    <div class="form-group">
                        <label class="form-label" for="profile-pass-actual">Contraseña Actual</label>
                        <input type="password" id="profile-pass-actual" class="form-control" placeholder="••••••••">
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label class="form-label" for="profile-pass-nueva">Nueva Contraseña</label>
                            <input type="password" id="profile-pass-nueva" class="form-control" placeholder="Mínimo 6 caracteres">
                        </div>
                        <div class="form-group">
                            <label class="form-label" for="profile-pass-confirm">Confirmar Nueva Contraseña</label>
                            <input type="password" id="profile-pass-confirm" class="form-control" placeholder="Repite la contraseña">
                        </div>
                    </div>

                    <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
                        <button type="button" class="btn btn-outline" onclick="ProfileManager.closeModal()">Cancelar</button>
                        <button type="submit" class="btn btn-primary" id="btn-save-profile">
                            <i class="fas fa-save"></i> Guardar Cambios
                        </button>
                    </div>
                </form>
            </div>
        </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    async openModal() {
        this.injectModal();
        const modal = document.getElementById(this.modalId);
        
        try {
            const apiBase = AppConfig.getApiBase();
            const res = await AppConfig.authFetch(`${apiBase}/perfil`);
            const json = await res.json();

            if (json.success && json.data) {
                document.getElementById('profile-nombre').value = json.data.nombre || '';
                document.getElementById('profile-usuario').value = json.data.usuario || '';
                document.getElementById('profile-pass-actual').value = '';
                document.getElementById('profile-pass-nueva').value = '';
                document.getElementById('profile-pass-confirm').value = '';
                modal.classList.add('active');
            } else {
                if (window.showNotification) {
                    window.showNotification("Sesión expirada o no iniciada.", "error");
                }
            }
        } catch (err) {
            console.error("Error al cargar perfil:", err);
            if (window.showNotification) {
                window.showNotification("Error al conectar con el servidor.", "error");
            }
        }
    },

    closeModal() {
        const modal = document.getElementById(this.modalId);
        if (modal) modal.classList.remove('active');
    },

    async handleSubmit(e) {
        e.preventDefault();
        const nombre = document.getElementById('profile-nombre').value.trim();
        const usuario = document.getElementById('profile-usuario').value.trim();
        const passActual = document.getElementById('profile-pass-actual').value;
        const passNueva = document.getElementById('profile-pass-nueva').value;
        const passConfirm = document.getElementById('profile-pass-confirm').value;

        if (!nombre || !usuario) {
            if (window.showNotification) {
                window.showNotification("Nombre y usuario son obligatorios.", "error");
            }
            return;
        }

        if (passNueva) {
            if (!passActual) {
                if (window.showNotification) {
                    window.showNotification("Debes ingresar tu contraseña actual para cambiarla.", "error");
                }
                return;
            }
            if (passNueva.length < 6) {
                if (window.showNotification) {
                    window.showNotification("La nueva contraseña debe tener al menos 6 caracteres.", "error");
                }
                return;
            }
            if (passNueva !== passConfirm) {
                if (window.showNotification) {
                    window.showNotification("Las nuevas contraseñas no coinciden.", "error");
                }
                return;
            }
        }

        const btn = document.getElementById('btn-save-profile');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Guardando...';

        const payload = {
            nombre: nombre,
            usuario: usuario
        };
        if (passNueva) {
            payload.password_actual = passActual;
            payload.password_nueva = passNueva;
        }

        try {
            const apiBase = AppConfig.getApiBase();
            const res = await AppConfig.authFetch(`${apiBase}/perfil`, {
                method: 'POST',
                body: payload
            });
            const json = await res.json();

            if (json.success) {
                if (window.showNotification) {
                    window.showNotification(json.message || "Perfil actualizado correctamente.", "success");
                }
                // Actualizar nombres en cabecera
                document.querySelectorAll('#current-user-name').forEach(el => {
                    el.textContent = json.user.nombre || json.user.usuario;
                });
                this.closeModal();
            } else {
                if (window.showNotification) {
                    window.showNotification(json.error || "No se pudo actualizar el perfil.", "error");
                }
            }
        } catch (err) {
            console.error("Error al guardar perfil:", err);
            if (window.showNotification) {
                window.showNotification("Error de conexión con el servidor.", "error");
            }
        } finally {
            btn.disabled = false;
            btn.innerHTML = '<i class="fas fa-save"></i> Guardar Cambios';
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    ProfileManager.init();
});
