/**
 * js/ui/referenceTables.ui.js
 * Modal de tablas náuticas de referencia (fijas, siempre iguales).
 *
 * Contenido:
 *   - Correcciones de altura (depresión, refracción, semidiámetro, paralaje)
 *   - Incrementos y correcciones (minutos/segundos)
 *   - Correcciones de la Luna
 *
 * Estas tablas NO dependen de la fecha: sirven para cualquier ejercicio.
 */

import { escapeHtml } from '../utils/html.js';
import { showToast } from './toast.ui.js';
import { logger } from '../utils/logger.js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
  || 'https://lizdcgchdwoejgvsywnn.supabase.co';

const BUCKET = 'tablas-nauticas';

/**
 * Tablas fijas. Para añadir una nueva, basta con subir el PDF al bucket
 * y agregar una entrada aquí.
 */
export const REFERENCE_TABLES = [
  {
    key: 'correcciones-altura',
    title: 'Correcciones de altura',
    subtitle: 'Depresión · refracción · semidiámetro · paralaje',
    detail: 'Sirve para pasar de altura instrumental (ai) a altura verdadera (av).',
    pages: 2,
    licenses: ['CY'],
  },
  {
    key: 'incrementos-correcciones',
    title: 'Incrementos y correcciones',
    subtitle: 'Minutos y segundos · Sol · Aries · Luna · planetas',
    detail: 'Sirve para interpolar el horario en Greenwich (hG) a los minutos y segundos de la observación.',
    pages: 30,
    licenses: ['CY'],
  },
  {
    key: 'correcciones-luna',
    title: 'Correcciones de la Luna',
    subtitle: 'Limbo inferior según paralaje horizontal',
    detail: 'Corrección específica de la Luna, que no aparece en la tabla general de estrellas y planetas.',
    pages: 4,
    licenses: ['CY'],
  },
];

function pdfUrl(key) {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}.pdf`;
}

/**
 * Abre el modal de tablas de referencia.
 */
export function openReferenceTables() {
  const modal  = document.getElementById('tables-modal');
  const listEl = document.getElementById('tables-list');
  if (!modal || !listEl) return;

  listEl.innerHTML = REFERENCE_TABLES.map(t => `
    <button
      type="button"
      data-action="openReferenceTable"
      data-key="${escapeHtml(t.key)}"
      data-title="${escapeHtml(t.title)}"
      class="w-full text-left flex items-start gap-3 p-3 rounded-xl border border-slate-200
             hover:border-amber-400 hover:bg-amber-50 transition-all group"
    >
      <span class="shrink-0 w-9 h-9 rounded-lg bg-amber-500 text-white text-lg
                   flex items-center justify-center group-hover:bg-amber-600 transition-colors">
        📐
      </span>
      <span class="flex-1 min-w-0">
        <span class="block font-bold text-sm text-slate-800">${escapeHtml(t.title)}</span>
        <span class="block text-[11px] text-slate-500 mt-0.5">${escapeHtml(t.subtitle)}</span>
        <span class="block text-[11px] text-slate-400 mt-1">${escapeHtml(t.detail)}</span>
      </span>
      <span class="shrink-0 text-[10px] font-bold text-amber-600 bg-amber-100
                   px-1.5 py-0.5 rounded mt-0.5">${t.pages} pág.</span>
    </button>
  `).join('');

  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

/**
 * Cierra el modal de tablas.
 */
export function closeReferenceTables() {
  const modal = document.getElementById('tables-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/**
 * Abre una tabla concreta en una pestaña nueva.
 * @param {HTMLElement} el - Botón con data-key
 */
export function openReferenceTable(el) {
  const key   = el?.dataset?.key;
  const title = el?.dataset?.title || 'Tabla';

  if (!key) {
    showToast('Tabla no disponible', 'warning');
    return;
  }

  try {
    window.open(pdfUrl(key), '_blank', 'noopener');
    logger.log('📐 Abriendo tabla:', title);
  } catch (e) {
    logger.error('Error abriendo tabla:', e);
    showToast('No se pudo abrir la tabla', 'error');
  }
}
