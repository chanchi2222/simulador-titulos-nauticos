/**
 * js/ui/toast.ui.js
 * Módulo encargado de mostrar notificaciones flotantes (Toasts) al usuario.
 * No depende de librerías externas, usa Tailwind para los estilos.
 */

/**
 * Muestra una notificación en la parte inferior de la pantalla.
 * @param {string} message - El texto a mostrar.
 * @param {string} type - El tipo de mensaje: 'success', 'error', 'warning', 'info'.
 * @param {number} duration - Duración en ms (por defecto 3000).
 */
export function showToast(message, type = 'info', duration = 3000) {
    // 1. Buscar o crear el contenedor de Toasts
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        // Clases de Tailwind para posicionamiento fijo
        container.className = "fixed bottom-6 left-1/2 transform -translate-x-1/2 w-full max-w-sm pointer-events-none z-[1000] px-4 flex flex-col gap-2";
        document.body.appendChild(container);
    }

    // 2. Definir estilos según el tipo
    const styles = {
        success: 'bg-emerald-600 text-white border-emerald-700',
        error: 'bg-red-600 text-white border-red-700',
        warning: 'bg-amber-500 text-white border-amber-600',
        info: 'bg-slate-800 text-white border-slate-900'
    };
    
    const icons = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };

    const bgClass = styles[type] || styles.info;
    const icon = icons[type] || icons.info;

    // 3. Crear el elemento Toast
    const toast = document.createElement('div');
    // Animaciones y estilos base
    toast.className = `${bgClass} px-4 py-3 rounded-xl shadow-xl flex items-center gap-3 transform transition-all duration-300 translate-y-10 opacity-0 border-b-4 pointer-events-auto`;
    toast.innerHTML = `
        <span class="text-lg">${icon}</span>
        <p class="font-bold text-sm">${message}</p>
    `;

    // 4. Añadir al DOM
    container.appendChild(toast);

    // 5. Animar entrada (necesita un pequeño delay para que CSS detecte el cambio)
    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-10', 'opacity-0');
    });

    // 6. Programar salida y eliminación
    setTimeout(() => {
        toast.classList.add('opacity-0', 'translate-y-4');
        // Esperar a que termine la transición CSS para borrar el nodo
        setTimeout(() => {
            if (toast.parentElement) toast.parentElement.removeChild(toast);
        }, 300);
    }, duration);
}

// Exponer globalmente para compatibilidad con código legacy o HTML inline
window.showToast = showToast;