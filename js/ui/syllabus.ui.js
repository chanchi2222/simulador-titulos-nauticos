/**
 * js/ui/syllabus.ui.js
 * Modal del temario teórico por titulación.
 */

import { state } from '../state.js';
import { SyllabusService } from '../services/syllabus.service.js';
import { getLicenseConfig } from '../config.js';
import { escapeHtml } from '../utils/html.js';
import { showToast } from './toast.ui.js';
import { logger } from '../utils/logger.js';

const LICENSE_LABELS = {
  PNB: 'PNB · Patrón de Navegación Básica',
  PER: 'PER · Patrón de Embarcaciones de Recreo',
  PY:  'PY · Patrón de Yate',
  CY:  'CY · Capitán de Yate',
};

/**
 * Abre el modal del temario de la titulación activa.
 */
export async function openSyllabus() {
  const modal    = document.getElementById('syllabus-modal');
  const titleEl  = document.getElementById('syllabus-title');
  const listEl   = document.getElementById('syllabus-list');
  const loaderEl = document.getElementById('syllabus-loader');
  const emptyEl  = document.getElementById('syllabus-empty');

  if (!modal) return;

  const license = state.app.activeLicense || 'PER';
  const config  = getLicenseConfig(license);

  if (titleEl) titleEl.textContent = LICENSE_LABELS[license] || license;
  if (loaderEl) loaderEl.classList.remove('hidden');
  if (emptyEl) emptyEl.classList.add('hidden');
  if (listEl) listEl.innerHTML = '';

  modal.classList.remove('hidden');
  modal.classList.add('flex');

  const units = await SyllabusService.getUnits(license);

  if (loaderEl) loaderEl.classList.add('hidden');

  if (!units || units.length === 0) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }

  // Construir lista de unidades
  const html = units.map(u => {
    // Extraer el nombre corto del tema desde config si coincide
    const topicMeta = config?.topics?.find(
      t => t.name.toLowerCase() === u.title.toLowerCase()
    );

    return `
      <button
        type="button"
        data-action="openSyllabusPdf"
        data-url="${escapeHtml(u.pdf_url)}"
        data-title="${escapeHtml(u.title)}"
        class="w-full text-left flex items-center gap-3 p-3 rounded-xl border border-slate-200
               hover:border-blue-400 hover:bg-blue-50 transition-all group"
      >
        <span class="shrink-0 w-9 h-9 rounded-lg bg-slate-900 text-white text-sm font-black
                     flex items-center justify-center group-hover:bg-blue-600 transition-colors">
          ${u.unit_number}
        </span>
        <span class="flex-1 min-w-0">
          <span class="block font-bold text-sm text-slate-800 truncate">${escapeHtml(u.title)}</span>
          ${topicMeta
            ? `<span class="block text-[11px] text-slate-500">${topicMeta.end - topicMeta.start + 1} preguntas en el examen</span>`
            : `<span class="block text-[11px] text-slate-500">Teoría oficial</span>`}
        </span>
        <span class="shrink-0 text-slate-400 group-hover:text-blue-600 text-lg">→</span>
      </button>
    `;
  }).join('');

  if (listEl) {
    listEl.innerHTML = `
      <div class="space-y-2">${html}</div>
      <p class="text-[11px] text-slate-400 text-center mt-4">
        📚 Temario oficial · ${units.length} ${units.length === 1 ? 'unidad' : 'unidades'}
      </p>
    `;
  }
}

/**
 * Cierra el modal del temario.
 */
export function closeSyllabus() {
  const modal = document.getElementById('syllabus-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/**
 * Abre un PDF del temario en una nueva pestaña.
 * @param {HTMLElement} el - Botón con dataset.url y dataset.title
 */
export function openSyllabusPdf(el) {
  const url   = el?.dataset?.url;
  const title = el?.dataset?.title || 'Temario';

  if (!url) {
    showToast('Esta unidad no tiene PDF disponible', 'warning');
    return;
  }

  try {
    window.open(url, '_blank', 'noopener');
    logger.log('📚 Abriendo temario:', title);
  } catch (e) {
    logger.error('Error abriendo PDF:', e);
    showToast('No se pudo abrir el PDF', 'error');
  }
}
