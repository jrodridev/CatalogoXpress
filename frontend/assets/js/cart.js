/**
 * CatálogoXpress - Controlador del Carrito de Compras & Checkout a WhatsApp
 */

const CartManager = {
    STORAGE_KEY: 'catalogoxpress_cart',

    getCart() {
        try {
            const raw = JSON.parse(localStorage.getItem(this.STORAGE_KEY)) || [];
            // Sanear residuos de comida ('15-20 min') de versiones anteriores
            return raw.map(item => {
                if (item.tiempo_entrega && item.tiempo_entrega.includes('min')) {
                    delete item.tiempo_entrega;
                }
                if (item.imagen_url && !item.imagen_url.startsWith('/') && !item.imagen_url.startsWith('http')) {
                    item.imagen_url = `/${item.imagen_url}`;
                }
                return item;
            });
        } catch (e) {
            return [];
        }
    },

    saveCart(cart) {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(cart));
        this.updateBadge();
        window.dispatchEvent(new CustomEvent('cartUpdated', { detail: cart }));
    },

    addToCart(product, quantity = 1) {
        let cart = this.getCart();
        const existingIndex = cart.findIndex(item => item.id === product.id);

        let imgUrl = product.imagen_url || '/assets/img/sistema/default_product.svg';
        if (!imgUrl.startsWith('/') && !imgUrl.startsWith('http')) {
            imgUrl = `/${imgUrl}`;
        }

        if (existingIndex > -1) {
            cart[existingIndex].quantity += quantity;
        } else {
            cart.push({
                id: product.id,
                nombre: product.nombre,
                precio: parseFloat(product.precio),
                imagen_url: imgUrl,
                quantity: quantity
            });
        }

        this.saveCart(cart);
        if (window.showNotification) {
            window.showNotification(`"${product.nombre}" agregado al carrito`, 'success');
        }
    },

    updateQuantity(index, delta) {
        let cart = this.getCart();
        if (cart[index]) {
            cart[index].quantity += delta;
            if (cart[index].quantity <= 0) {
                cart.splice(index, 1);
            }
            this.saveCart(cart);
        }
    },

    removeItem(index) {
        let cart = this.getCart();
        if (cart[index]) {
            const removed = cart.splice(index, 1);
            this.saveCart(cart);
            if (window.showNotification) {
                window.showNotification(`Producto eliminado del carrito`, 'info');
            }
        }
    },

    clearCart() {
        localStorage.removeItem(this.STORAGE_KEY);
        this.updateBadge();
        window.dispatchEvent(new CustomEvent('cartUpdated', { detail: [] }));
    },

    getTotal() {
        const cart = this.getCart();
        return cart.reduce((sum, item) => sum + (item.precio * item.quantity), 0);
    },

    getCount() {
        const cart = this.getCart();
        return cart.reduce((sum, item) => sum + item.quantity, 0);
    },

    updateBadge() {
        const count = this.getCount();
        document.querySelectorAll('.cart-badge').forEach(badge => {
            badge.textContent = count;
            badge.style.display = count > 0 ? 'flex' : 'none';
        });
    },

    // Enviar pedido a WhatsApp
    sendOrderToWhatsApp(customerData = {}) {
        const cart = this.getCart();
        if (cart.length === 0) {
            if (window.showNotification) {
                window.showNotification("Tu carrito está vacío. Agrega productos primero.", "error");
            }
            return;
        }

        const bName = window.businessName || 'CatálogoXpress';
        const total = this.getTotal().toFixed(2);
        const currency = window.businessCurrency || 'Bs';
        const rawPhone = window.whatsappNumber || '59173612232';
        // Limpiar número telefónico: sólo dígitos
        const cleanPhone = rawPhone.replace(/\D/g, '');

        // Estructura del mensaje de WhatsApp
        let msg = `🛍️ *NUEVO PEDIDO - ${bName.toUpperCase()}*\n`;
        msg += `--------------------------------------\n\n`;
        msg += `¡Hola! Deseo realizar el siguiente pedido desde el catálogo digital:\n\n`;

        cart.forEach(item => {
            const subtotal = (item.precio * item.quantity).toFixed(2);
            msg += `• *${item.quantity}x ${item.nombre}*\n`;
            msg += `  Precio: ${item.precio} ${currency} c/u | Subtotal: *${subtotal} ${currency}*\n`;
        });

        msg += `\n--------------------------------------\n`;
        msg += `💰 *TOTAL A PAGAR: ${total} ${currency}*\n\n`;

        // Datos del cliente si se proporcionaron
        if (customerData.nombre || customerData.direccion || customerData.tipoEntrega || customerData.metodoPago || customerData.gpsUrl) {
            msg += `📋 *DATOS DE ENTREGA:*\n`;
            if (customerData.nombre) msg += `👤 *Cliente:* ${customerData.nombre}\n`;
            if (customerData.telefono) msg += `📱 *Teléfono:* ${customerData.telefono}\n`;
            if (customerData.tipoEntrega) msg += `🛵 *Modalidad:* ${customerData.tipoEntrega}\n`;
            if (customerData.metodoPago) msg += `💳 *Método de Pago:* ${customerData.metodoPago}\n`;
            if (customerData.direccion) msg += `📍 *Dirección:* ${customerData.direccion}\n`;
            if (customerData.gpsUrl && (!customerData.direccion || !customerData.direccion.includes(customerData.gpsUrl))) {
                msg += `📍 *Ubicación GPS:* ${customerData.gpsUrl}\n`;
            }
            if (customerData.notas) msg += `📝 *Notas:* ${customerData.notas}\n`;
            msg += `--------------------------------------\n\n`;
        }

        msg += `Por favor confirmen mi pedido para coordinar el pago (QR o Efectivo) y la entrega. ¡Muchas gracias!`;

        const encodedMsg = encodeURIComponent(msg);
        
        // Enlace universal oficial de WhatsApp: funciona en celular (app directa), laptop/PC (WhatsApp Web y app de escritorio)
        const universalWaUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodedMsg}`;

        // Abrir en nueva ventana/pestaña limpia
        window.open(universalWaUrl, '_blank', 'noopener,noreferrer');

        // Vaciar carrito tras confirmación
        this.clearCart();

        if (window.showNotification) {
            window.showNotification("¡Pedido generado! Abriendo WhatsApp...", "success");
        }
    }
};

document.addEventListener('DOMContentLoaded', () => {
    CartManager.updateBadge();
});
