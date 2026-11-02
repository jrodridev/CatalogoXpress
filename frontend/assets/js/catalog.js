/**
 * CatálogoXpress - Controlador del Catálogo Público
 * Carga de productos, filtrado reactivo por categorías, búsqueda y control de stock
 */

const CatalogController = {
    products: [],
    activeCategory: 'Todos',
    searchQuery: '',

    async init() {
        await this.loadProducts();
        this.setupEventListeners();
    },

    async loadProducts() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;

        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 50px 20px;">
                <i class="fas fa-spinner fa-spin" style="font-size: 2.5rem; color: var(--color-primary);"></i>
                <p style="margin-top: 14px; color: var(--color-text-muted);">Cargando catálogo delicioso...</p>
            </div>
        `;

        try {
            const apiBase = AppConfig.getApiBase();
            const res = await fetch(`${apiBase}/productos`);
            const json = await res.json();

            if (json.success && Array.isArray(json.data)) {
                this.products = json.data;
                if (this.products.length === 0) {
                    this.renderEmptyCatalog();
                } else {
                    this.renderCategories();
                    this.renderProducts();
                }
            } else {
                this.renderEmptyCatalog();
            }
        } catch (err) {
            console.error("Error al cargar productos:", err);
            this.renderEmpty("No se pudo conectar con el catálogo. Verifique el backend.");
        }
    },

    setupEventListeners() {
        // Buscador reactivo
        const searchInput = document.getElementById('catalog-search');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchQuery = e.target.value.toLowerCase().trim();
                this.renderProducts();
            });
        }
    },

    renderCategories() {
        const container = document.getElementById('category-chips');
        if (!container) return;

        const categories = ['Todos', ...new Set(this.products.map(p => p.categoria).filter(Boolean))];

        container.innerHTML = categories.map(cat => `
            <button class="category-chip ${cat === this.activeCategory ? 'active' : ''}" 
                    onclick="CatalogController.setCategory('${cat}')">
                ${cat}
            </button>
        `).join('');
    },

    setCategory(category) {
        this.activeCategory = category;
        this.renderCategories();
        this.renderProducts();
    },

    getFilteredProducts() {
        return this.products.filter(p => {
            const matchesCat = (this.activeCategory === 'Todos') || (p.categoria === this.activeCategory);
            const matchesSearch = !this.searchQuery || 
                p.nombre.toLowerCase().includes(this.searchQuery) || 
                (p.descripcion && p.descripcion.toLowerCase().includes(this.searchQuery));
            return matchesCat && matchesSearch;
        });
    },

    renderProducts() {
        const grid = document.getElementById('products-grid');
        if (!grid) return;

        const filtered = this.getFilteredProducts();

        if (filtered.length === 0) {
            this.renderEmpty("No se encontraron productos que coincidan con la búsqueda.");
            return;
        }

        const currency = window.businessCurrency || 'Bs';

        grid.innerHTML = filtered.map(p => {
            const isOutOfStock = p.stock <= 0;
            const stockBadge = isOutOfStock
                ? `<span class="badge badge-danger">Agotado</span>`
                : `<span class="badge badge-success">En Stock (${p.stock})</span>`;

            const deliveryBadge = (p.tiempo_entrega && !p.tiempo_entrega.toLowerCase().includes('min')) 
                ? `<div class="product-delivery-badge"><i class="fas fa-truck"></i> ${p.tiempo_entrega}</div>` 
                : '';

            let imageSrc = p.imagen_url || 'assets/img/sistema/default_product.svg';
            if (imageSrc.startsWith('uploads/')) imageSrc = `/${imageSrc}`;

            return `
                <div class="product-card" id="product-${p.id}">
                    <div class="product-thumb-wrapper">
                        <img src="${imageSrc}" alt="${p.nombre}" class="product-thumb" loading="lazy" 
                             onerror="this.onerror=null;this.src='assets/img/sistema/default_product.svg';">
                        ${deliveryBadge}
                        <div class="product-stock-badge">${stockBadge}</div>
                    </div>
                    <div class="product-body">
                        <div class="product-category">${p.categoria || 'Especial'}</div>
                        <h3 class="product-title">${p.nombre}</h3>
                        <p class="product-description">${p.descripcion || 'Sin descripción detallada.'}</p>
                        
                        <div class="product-footer">
                            <div class="product-price-box">
                                <span class="price-currency">${currency}</span>
                                <span class="price-amount">${parseFloat(p.precio).toFixed(2)}</span>
                            </div>

                            <div class="card-actions">
                                ${!isOutOfStock ? `
                                    <div class="qty-control">
                                        <button class="qty-btn" onclick="CatalogController.changeQty(${p.id}, -1)">-</button>
                                        <span class="qty-value" id="qty-val-${p.id}">1</span>
                                        <button class="qty-btn" onclick="CatalogController.changeQty(${p.id}, 1, ${p.stock})">+</button>
                                    </div>
                                    <button class="btn-add-cart" onclick="CatalogController.addToCart(${p.id})">
                                        <i class="fas fa-cart-plus"></i> Agregar
                                    </button>
                                ` : `
                                    <button class="btn-add-cart" disabled>
                                        <i class="fas fa-ban"></i> Agotado
                                    </button>
                                `}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    },

    changeQty(productId, delta, maxStock = 999) {
        const qtyEl = document.getElementById(`qty-val-${productId}`);
        if (!qtyEl) return;
        let current = parseInt(qtyEl.textContent) || 1;
        current += delta;
        if (current < 1) current = 1;
        if (current > maxStock) current = maxStock;
        qtyEl.textContent = current;
    },

    addToCart(productId) {
        const prod = this.products.find(p => p.id === productId);
        if (!prod || prod.stock <= 0) return;

        const qtyEl = document.getElementById(`qty-val-${productId}`);
        const qty = qtyEl ? parseInt(qtyEl.textContent) || 1 : 1;

        CartManager.addToCart(prod, qty);

        // Resetear contador a 1 después de agregar
        if (qtyEl) qtyEl.textContent = 1;
    },

    renderEmptyCatalog() {
        const chips = document.getElementById('category-chips');
        if (chips) chips.innerHTML = '';

        const grid = document.getElementById('products-grid');
        if (!grid) return;
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 70px 20px; max-width: 580px; margin: 0 auto;">
                <div style="width: 76px; height: 76px; border-radius: 50%; background: var(--color-primary-glow); display: inline-flex; align-items: center; justify-content: center; margin-bottom: 20px;">
                    <i class="fas fa-boxes" style="font-size: 2.2rem; color: var(--color-primary);"></i>
                </div>
                <h3 style="font-size: 1.6rem; font-weight: 800; color: var(--color-heading); margin-bottom: 10px;">Catálogo Listo &amp; En Blanco</h3>
                <p style="color: var(--color-text-muted); font-size: 1rem; line-height: 1.6; margin-bottom: 24px;">
                    El sistema está inicializado en blanco sin datos precargados. Puedes comenzar a registrar tus productos desde el panel.
                </p>
                <div style="display: flex; gap: 14px; justify-content: center; flex-wrap: wrap;">
                    <a href="/panel/login" class="btn btn-primary">
                        <i class="fas fa-plus-circle"></i> Gestionar Productos
                    </a>
                </div>
            </div>
        `;
    },

    renderEmpty(message) {
        const grid = document.getElementById('products-grid');
        if (!grid) return;
        grid.innerHTML = `
            <div style="grid-column: 1/-1; text-align: center; padding: 60px 20px;">
                <i class="fas fa-box-open" style="font-size: 3.5rem; color: var(--color-primary); opacity: 0.7;"></i>
                <h3 style="margin-top: 18px; margin-bottom: 8px;">Sin resultados</h3>
                <p style="color: var(--color-text-muted); max-width: 450px; margin: 0 auto 20px;">${message}</p>
                <button class="btn btn-primary" onclick="CatalogController.resetFilters()">
                    <i class="fas fa-sync-alt"></i> Ver Todos los Productos
                </button>
            </div>
        `;
    },

    resetFilters() {
        this.activeCategory = 'Todos';
        this.searchQuery = '';
        const searchInput = document.getElementById('catalog-search');
        if (searchInput) searchInput.value = '';
        this.renderCategories();
        this.renderProducts();
    }
};

document.addEventListener('DOMContentLoaded', () => {
    CatalogController.init();
});
