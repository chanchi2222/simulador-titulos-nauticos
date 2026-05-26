/**
 * js/ui/interactions.ui.js
 * Micro-interacciones y feedback visual mejorado para botones y acciones.
 */

/**
 * Aplica clases de interacción mejorada a botones específicos
 */
export function enhanceButtonInteractions() {
  // Selectores de botones a mejorar
  const buttonSelectors = [
    '.exam-button',
    '.top-btn',
    '[data-action="startExam"]',
    '[data-action="correctExam"]',
    '[data-action="startSurvival"]',
    '[data-action="openHistory"]',
    '[data-action="showPremiumModal"]',
    'button[type="submit"]',
  ];

  buttonSelectors.forEach(selector => {
    document.querySelectorAll(selector).forEach(btn => {
      if (!btn.classList.contains('btn-enhanced')) {
        btn.classList.add('btn-ripple', 'btn-interactive', 'btn-enhanced');
      }
    });
  });
}

/**
 * Añade efecto ripple manual a un botón específico
 * @param {HTMLElement} button - Elemento botón
 */
export function addRippleEffect(button) {
  if (!button) return;

  const ripple = document.createElement('span');
  ripple.className = 'ripple-effect';
  ripple.style.cssText = `
    position: absolute;
    border-radius: 50%;
    background: rgba(255, 255, 255, 0.6);
    transform: scale(0);
    animation: ripple 0.6s ease-out;
    pointer-events: none;
  `;

  const rect = button.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height);
  const x = event?.clientX - rect.left - size / 2 || 0;
  const y = event?.clientY - rect.top - size / 2 || 0;

  ripple.style.width = ripple.style.height = `${size}px`;
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;

  button.style.position = 'relative';
  button.style.overflow = 'hidden';
  button.appendChild(ripple);

  setTimeout(() => ripple.remove(), 600);
}

/**
 * Muestra estado de loading en un botón específico
 * @param {HTMLElement|string} button - Elemento o selector
 * @param {boolean} loading - true para mostrar, false para ocultar
 */
export function setButtonLoading(button, loading = true) {
  const btn = typeof button === 'string' ? document.querySelector(button) : button;
  if (!btn) return;

  if (loading) {
    btn.setAttribute('data-original-text', btn.textContent);
    btn.classList.add('btn-loading');
    btn.disabled = true;
  } else {
    const originalText = btn.getAttribute('data-original-text');
    if (originalText) {
      btn.textContent = originalText;
      btn.removeAttribute('data-original-text');
    }
    btn.classList.remove('btn-loading');
    btn.disabled = false;
  }
}

/**
 * Añade animación de "success" a un botón
 * @param {HTMLElement|string} button - Elemento o selector
 */
export function showButtonSuccess(button) {
  const btn = typeof button === 'string' ? document.querySelector(button) : button;
  if (!btn) return;

  const originalBg = btn.style.backgroundColor;
  const originalText = btn.textContent;

  btn.style.backgroundColor = '#22c55e';
  btn.textContent = '✓ Completado';
  btn.style.transition = 'all 0.3s ease';

  setTimeout(() => {
    btn.style.backgroundColor = originalBg;
    btn.textContent = originalText;
  }, 2000);
}

/**
 * Añade animación de "error" a un botón
 * @param {HTMLElement|string} button - Elemento o selector
 */
export function showButtonError(button) {
  const btn = typeof button === 'string' ? document.querySelector(button) : button;
  if (!btn) return;

  btn.classList.add('animate-shake');
  setTimeout(() => btn.classList.remove('animate-shake'), 500);
}

/**
 * Inicializa observador para auto-mejorar botones nuevos
 */
export function initButtonEnhancer() {
  // Mejorar botones existentes
  enhanceButtonInteractions();

  // Observar nuevos botones añadidos al DOM
  const observer = new MutationObserver((mutations) => {
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === 1) { // Element node
          if (node.tagName === 'BUTTON' || node.matches?.('[data-action]')) {
            if (!node.classList.contains('btn-enhanced')) {
              node.classList.add('btn-ripple', 'btn-interactive', 'btn-enhanced');
            }
          }
          // También revisar hijos
          node.querySelectorAll?.('button, [data-action]').forEach(btn => {
            if (!btn.classList.contains('btn-enhanced')) {
              btn.classList.add('btn-ripple', 'btn-interactive', 'btn-enhanced');
            }
          });
        }
      });
    });
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });
}

/**
 * Añade animación de shake para errores
 */
export function addShakeAnimation() {
  if (document.getElementById('shake-animation-style')) return;

  const style = document.createElement('style');
  style.id = 'shake-animation-style';
  style.textContent = `
    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-10px); }
      75% { transform: translateX(10px); }
    }
    .animate-shake {
      animation: shake 0.3s ease-in-out;
    }
  `;
  document.head.appendChild(style);
}
