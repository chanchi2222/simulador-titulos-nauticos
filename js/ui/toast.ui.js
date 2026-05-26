/**
 * js/ui/toast.ui.js
 * Sistema mejorado de notificaciones flotantes (Toasts).
 * Soporta iconos, acciones (undo/retry), dismiss manual, y animaciones suaves.
 */

/**
 * Muestra una notificación mejorada en la pantalla
 * @param {string|object} messageOrOptions - Mensaje de texto o objeto de opciones
 * @param {string} type - El tipo de mensaje: 'success', 'error', 'warning', 'info'
 * @param {number} duration - Duración en ms (0 = no auto-cierra)
 * @returns {object} - Objeto con método .dismiss()
 */
export function showToast(messageOrOptions, type = 'info', duration = 3000) {
  // Soporte para ambos formatos: showToast('texto') o showToast({ message, type, action })
  const options = typeof messageOrOptions === 'string'
    ? { message: messageOrOptions, type, duration }
    : { type: 'info', duration: 3000, ...messageOrOptions };

  const { message, action, dismissible = true, position = 'bottom' } = options;
  type = options.type || type;
  duration = options.duration ?? duration;

  // 1. Buscar o crear contenedor
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    const positionClass = position === 'top'
      ? 'top-6'
      : 'bottom-6';
    container.className = `fixed ${positionClass} left-1/2 transform -translate-x-1/2 w-full max-w-md pointer-events-none z-[1000] px-4 flex flex-col gap-2`;
    document.body.appendChild(container);
  }

  // 2. Definir estilos según tipo
  const styles = {
    success: {
      bg: 'bg-gradient-to-r from-emerald-500 to-emerald-600',
      border: 'border-emerald-400',
      icon: `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd"/></svg>`
    },
    error: {
      bg: 'bg-gradient-to-r from-red-500 to-red-600',
      border: 'border-red-400',
      icon: `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clip-rule="evenodd"/></svg>`
    },
    warning: {
      bg: 'bg-gradient-to-r from-amber-500 to-orange-500',
      border: 'border-amber-400',
      icon: `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clip-rule="evenodd"/></svg>`
    },
    info: {
      bg: 'bg-gradient-to-r from-blue-500 to-blue-600',
      border: 'border-blue-400',
      icon: `<svg class="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clip-rule="evenodd"/></svg>`
    }
  };

  const style = styles[type] || styles.info;

  // 3. Crear toast
  const toast = document.createElement('div');
  toast.className = `${style.bg} text-white px-4 py-3 rounded-xl shadow-2xl flex items-center justify-between gap-3 transform transition-all duration-300 translate-y-10 opacity-0 border-l-4 ${style.border} pointer-events-auto backdrop-blur-sm`;

  let html = `
    <div class="flex items-center gap-3 flex-1">
      <div class="flex-shrink-0">${style.icon}</div>
      <p class="font-semibold text-sm leading-tight">${message}</p>
    </div>
  `;

  // Añadir botón de acción si existe
  if (action) {
    html += `
      <button class="toast-action-btn ml-2 px-3 py-1 bg-white bg-opacity-20 hover:bg-opacity-30 rounded-lg text-xs font-bold transition-all duration-200 backdrop-blur-sm whitespace-nowrap">
        ${action.label || 'Acción'}
      </button>
    `;
  }

  // Añadir botón de cerrar si es dismissible
  if (dismissible) {
    html += `
      <button class="toast-close-btn ml-2 p-1 hover:bg-white hover:bg-opacity-20 rounded-full transition-all duration-200">
        <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
          <path fill-rule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clip-rule="evenodd"/>
        </svg>
      </button>
    `;
  }

  toast.innerHTML = html;

  // 4. Añadir al DOM
  container.appendChild(toast);

  // 5. Event listeners
  const closeBtn = toast.querySelector('.toast-close-btn');
  const actionBtn = toast.querySelector('.toast-action-btn');

  const dismiss = () => {
    toast.classList.add('opacity-0', 'translate-y-4', 'scale-95');
    setTimeout(() => {
      if (toast.parentElement) toast.parentElement.removeChild(toast);
    }, 300);
  };

  if (closeBtn) {
    closeBtn.addEventListener('click', dismiss);
  }

  if (actionBtn && action?.onClick) {
    actionBtn.addEventListener('click', () => {
      action.onClick();
      dismiss();
    });
  }

  // 6. Animar entrada
  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-10', 'opacity-0');
  });

  // 7. Auto-cerrar si duration > 0
  let timeoutId;
  if (duration > 0) {
    timeoutId = setTimeout(dismiss, duration);
  }

  // 8. Retornar control del toast
  return {
    dismiss,
    element: toast,
    updateMessage: (newMessage) => {
      const textEl = toast.querySelector('p');
      if (textEl) textEl.textContent = newMessage;
    }
  };
}

/**
 * Toast de éxito con confirmación
 */
export function showSuccessToast(message, duration = 2500) {
  return showToast({ message, type: 'success', duration });
}

/**
 * Toast de error con opción de reintentar
 */
export function showErrorToast(message, retryCallback = null, duration = 4000) {
  return showToast({
    message,
    type: 'error',
    duration,
    action: retryCallback ? {
      label: 'Reintentar',
      onClick: retryCallback
    } : null
  });
}

/**
 * Toast de loading persistente (no auto-cierra)
 */
export function showLoadingToast(message = 'Cargando...') {
  return showToast({
    message,
    type: 'info',
    duration: 0,
    dismissible: false
  });
}
