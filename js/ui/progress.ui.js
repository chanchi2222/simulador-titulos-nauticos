/**
 * js/ui/progress.ui.js
 * Sistema de progress feedback para operaciones largas.
 * Muestra indicadores específicos y mensajes contextuales.
 */

let currentProgressOverlay = null;

/**
 * Muestra overlay de progreso con mensaje contextual
 * @param {object} options - Opciones de configuración
 * @returns {object} - Control del overlay con métodos update() y hide()
 */
export function showProgressOverlay(options = {}) {
  const {
    message = 'Procesando...',
    submessage = '',
    type = 'spinner', // 'spinner', 'progress', 'steps'
    progress = 0, // 0-100 para type='progress'
    dismissible = false
  } = options;

  // Ocultar overlay anterior si existe
  if (currentProgressOverlay) {
    currentProgressOverlay.hide();
  }

  // Crear overlay
  const overlay = document.createElement('div');
  overlay.id = 'progress-overlay';
  overlay.className = 'fixed inset-0 bg-black bg-opacity-50 z-[200] flex items-center justify-center backdrop-blur-sm animate-fade-in';

  let content = '';

  if (type === 'spinner') {
    content = `
      <div class="bg-white rounded-2xl shadow-2xl p-8 max-w-sm mx-4 text-center">
        <div class="spinner mb-4 mx-auto"></div>
        <h3 class="text-lg font-bold text-slate-800 mb-2">${message}</h3>
        ${submessage ? `<p class="text-sm text-slate-600">${submessage}</p>` : ''}
      </div>
    `;
  } else if (type === 'progress') {
    content = `
      <div class="bg-white rounded-2xl shadow-2xl p-8 max-w-sm mx-4">
        <h3 class="text-lg font-bold text-slate-800 mb-3 text-center">${message}</h3>
        <div class="w-full h-3 bg-slate-200 rounded-full overflow-hidden mb-2">
          <div id="progress-bar-fill" class="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300 ease-out" style="width: ${progress}%"></div>
        </div>
        <p id="progress-percentage" class="text-sm font-bold text-center text-slate-700">${Math.round(progress)}%</p>
        ${submessage ? `<p class="text-xs text-slate-500 text-center mt-2">${submessage}</p>` : ''}
      </div>
    `;
  } else if (type === 'steps') {
    content = `
      <div class="bg-white rounded-2xl shadow-2xl p-8 max-w-md mx-4">
        <h3 class="text-lg font-bold text-slate-800 mb-4 text-center">${message}</h3>
        <div id="progress-steps" class="space-y-3">
          <!-- Los steps se añaden dinámicamente -->
        </div>
      </div>
    `;
  }

  if (dismissible) {
    content = content.replace('</div>', `
      <button id="progress-dismiss-btn" class="mt-4 text-sm text-slate-500 hover:text-slate-700 font-medium">
        Cerrar
      </button>
      </div>
    `);
  }

  overlay.innerHTML = content;
  document.body.appendChild(overlay);

  // Event listener para dismiss
  if (dismissible) {
    const dismissBtn = overlay.querySelector('#progress-dismiss-btn');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => hide());
    }
  }

  // API de control
  const hide = () => {
    overlay.style.opacity = '0';
    setTimeout(() => {
      if (overlay.parentElement) {
        overlay.parentElement.removeChild(overlay);
      }
      currentProgressOverlay = null;
    }, 300);
  };

  const updateProgress = (newProgress) => {
    const fill = overlay.querySelector('#progress-bar-fill');
    const percentage = overlay.querySelector('#progress-percentage');
    if (fill) fill.style.width = `${newProgress}%`;
    if (percentage) percentage.textContent = `${Math.round(newProgress)}%`;
  };

  const updateMessage = (newMessage, newSubmessage = '') => {
    const msgEl = overlay.querySelector('h3');
    const subMsgEl = overlay.querySelector('p');
    if (msgEl) msgEl.textContent = newMessage;
    if (subMsgEl && newSubmessage) subMsgEl.textContent = newSubmessage;
  };

  const addStep = (stepText, status = 'pending') => {
    const stepsContainer = overlay.querySelector('#progress-steps');
    if (!stepsContainer) return;

    const icons = {
      pending: '⏳',
      active: '🔄',
      done: '✅',
      error: '❌'
    };

    const colors = {
      pending: 'text-slate-400',
      active: 'text-blue-600',
      done: 'text-green-600',
      error: 'text-red-600'
    };

    const step = document.createElement('div');
    step.className = `flex items-center gap-3 ${colors[status]}`;
    step.innerHTML = `
      <span class="text-xl">${icons[status]}</span>
      <span class="font-medium">${stepText}</span>
    `;
    step.setAttribute('data-step-text', stepText);

    stepsContainer.appendChild(step);
  };

  const updateStep = (stepText, newStatus) => {
    const stepsContainer = overlay.querySelector('#progress-steps');
    if (!stepsContainer) return;

    const step = Array.from(stepsContainer.children).find(
      el => el.getAttribute('data-step-text') === stepText
    );

    if (step) {
      const icons = {
        pending: '⏳',
        active: '🔄',
        done: '✅',
        error: '❌'
      };

      const colors = {
        pending: 'text-slate-400',
        active: 'text-blue-600',
        done: 'text-green-600',
        error: 'text-red-600'
      };

      step.className = `flex items-center gap-3 ${colors[newStatus]}`;
      step.querySelector('span:first-child').textContent = icons[newStatus];
    }
  };

  currentProgressOverlay = {
    hide,
    updateProgress,
    updateMessage,
    addStep,
    updateStep,
    element: overlay
  };

  return currentProgressOverlay;
}

/**
 * Oculta el overlay de progreso actual
 */
export function hideProgressOverlay() {
  if (currentProgressOverlay) {
    currentProgressOverlay.hide();
  }
}

/**
 * Progress específico para corrección de examen
 */
export function showExamCorrectionProgress() {
  const progress = showProgressOverlay({
    type: 'steps',
    message: 'Corrigiendo examen...',
    dismissible: false
  });

  progress.addStep('Analizando respuestas', 'active');
  progress.addStep('Calculando puntuación', 'pending');
  progress.addStep('Identificando temas fallados', 'pending');
  progress.addStep('Guardando resultados', 'pending');

  return progress;
}

/**
 * Progress específico para carga de preguntas
 */
export function showLoadingQuestionsProgress(count = 45) {
  return showProgressOverlay({
    type: 'progress',
    message: 'Cargando preguntas...',
    submessage: `Preparando ${count} preguntas del examen`,
    progress: 0
  });
}

/**
 * Progress específico para guardado de datos
 */
export function showSavingProgress() {
  return showProgressOverlay({
    type: 'spinner',
    message: 'Guardando datos...',
    submessage: 'Un momento por favor'
  });
}

/**
 * Mini progress inline (no fullscreen)
 * @param {string} containerId - ID del contenedor donde insertar
 * @param {string} message - Mensaje a mostrar
 */
export function showInlineProgress(containerId, message = 'Cargando...') {
  const container = document.getElementById(containerId);
  if (!container) return null;

  const progressEl = document.createElement('div');
  progressEl.className = 'flex items-center justify-center gap-3 p-4 bg-blue-50 rounded-lg border border-blue-200 animate-fade-in';
  progressEl.innerHTML = `
    <div class="spinner" style="width: 20px; height: 20px; border-width: 2px;"></div>
    <span class="text-sm font-semibold text-blue-700">${message}</span>
  `;

  container.innerHTML = '';
  container.appendChild(progressEl);

  return {
    hide: () => {
      if (progressEl.parentElement) {
        progressEl.remove();
      }
    },
    updateMessage: (newMessage) => {
      const span = progressEl.querySelector('span');
      if (span) span.textContent = newMessage;
    }
  };
}
