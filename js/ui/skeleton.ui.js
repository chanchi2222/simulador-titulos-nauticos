/**
 * js/ui/skeleton.ui.js
 * Skeleton loaders para mejorar la percepción de velocidad de carga.
 */

/**
 * Muestra skeleton loaders en el grid de exámenes
 * @param {number} count - Número de skeletons a mostrar (default: 6)
 */
export function showExamGridSkeleton(count = 6) {
  const grid = document.getElementById('exam-selection-grid');
  if (!grid) return;

  grid.innerHTML = '';

  for (let i = 0; i < count; i++) {
    const skeleton = document.createElement('div');
    skeleton.className = 'skeleton-exam-card animate-fade-in';
    skeleton.style.animationDelay = `${i * 50}ms`;

    skeleton.innerHTML = `
      <div class="skeleton skeleton-title"></div>
      <div class="skeleton skeleton-subtitle"></div>
      <div class="flex justify-between items-center mt-auto">
        <div class="skeleton" style="width: 60px; height: 20px;"></div>
        <div class="skeleton" style="width: 40px; height: 20px;"></div>
      </div>
    `;

    grid.appendChild(skeleton);
  }
}

/**
 * Muestra skeleton loader en la lista de historial
 * @param {number} count - Número de skeletons a mostrar (default: 5)
 */
export function showHistoryListSkeleton(count = 5) {
  const list = document.getElementById('exam-history-list');
  if (!list) return;

  list.innerHTML = '';

  for (let i = 0; i < count; i++) {
    const skeleton = document.createElement('div');
    skeleton.className = 'flex justify-between items-center p-3 bg-white border border-slate-200 rounded-lg';
    skeleton.style.animationDelay = `${i * 40}ms`;

    skeleton.innerHTML = `
      <div class="flex flex-col items-start gap-2 flex-1">
        <div class="skeleton" style="width: 60%; height: 18px;"></div>
        <div class="skeleton" style="width: 30%; height: 14px;"></div>
      </div>
      <div class="skeleton" style="width: 80px; height: 28px; border-radius: 9999px;"></div>
    `;

    list.appendChild(skeleton);
  }
}

/**
 * Muestra skeleton loader para gráficos
 */
export function showChartSkeleton(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const container = canvas.parentElement;
  if (!container) return;

  // Ocultar canvas
  canvas.style.display = 'none';

  // Crear skeleton
  const skeleton = document.createElement('div');
  skeleton.className = 'skeleton';
  skeleton.style.width = '100%';
  skeleton.style.height = '100%';
  skeleton.setAttribute('data-skeleton-for', canvasId);

  container.appendChild(skeleton);
}

/**
 * Oculta skeleton loader de gráfico
 */
export function hideChartSkeleton(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  canvas.style.display = 'block';

  const container = canvas.parentElement;
  if (!container) return;

  const skeleton = container.querySelector(`[data-skeleton-for="${canvasId}"]`);
  if (skeleton) {
    skeleton.remove();
  }
}

/**
 * Muestra skeleton loader genérico en un contenedor
 * @param {string} containerId - ID del contenedor
 * @param {string} type - Tipo de skeleton: 'card', 'list', 'text'
 */
export function showSkeleton(containerId, type = 'card') {
  const container = document.getElementById(containerId);
  if (!container) return;

  let html = '';

  switch (type) {
    case 'card':
      html = `
        <div class="skeleton-exam-card">
          <div class="skeleton skeleton-title"></div>
          <div class="skeleton skeleton-subtitle"></div>
        </div>
      `;
      break;

    case 'list':
      html = Array(3).fill(0).map(() => `
        <div class="flex items-center gap-3 p-3 mb-2">
          <div class="skeleton" style="width: 48px; height: 48px; border-radius: 50%;"></div>
          <div class="flex-1">
            <div class="skeleton mb-2" style="width: 70%; height: 16px;"></div>
            <div class="skeleton" style="width: 40%; height: 12px;"></div>
          </div>
        </div>
      `).join('');
      break;

    case 'text':
      html = `
        <div class="skeleton mb-3" style="width: 100%; height: 16px;"></div>
        <div class="skeleton mb-3" style="width: 90%; height: 16px;"></div>
        <div class="skeleton mb-3" style="width: 80%; height: 16px;"></div>
      `;
      break;
  }

  container.innerHTML = html;
}
