/**
 * js/ui/referenceTables.ui.js
 * Modal de tablas náuticas de referencia (fijas, siempre iguales).
 *
 * Estas tablas NO dependen de la fecha: sirven para cualquier ejercicio de CY.
 *   - Correcciones de altura (depresión, refracción, semidiámetro, paralaje)
 *   - Incrementos y correcciones (minutos/segundos)
 *   - Correcciones de la Luna
 *
 * El PDF se muestra DENTRO de la app (iframe) para no salir del examen.
 * Hay un enlace para abrirlo en pestaña nueva si se prefiere.
 */

import { escapeHtml } from '../utils/html.js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
  || 'https://lizdcgchdwoejgvsywnn.supabase.co';

const BUCKET = 'tablas-nauticas';

/**
 * Tablas fijas. Para añadir una nueva: subir el PDF al bucket `tablas-nauticas`
 * con el nombre `{key}.pdf` y agregar una entrada aquí.
 */
export const REFERENCE_TABLES = [
  {
    key: 'correcciones-altura',
    title: 'Correcciones de altura',
    subtitle: 'Depresión · refracción · semidiámetro · paralaje',
    detail: 'Pasar de altura instrumental (ai) a altura verdadera (av).',
    pages: 2,
  },
  {
    key: 'incrementos-correcciones',
    title: 'Incrementos y correcciones',
    subtitle: 'Minutos y segundos · Sol · Aries · Luna · planetas',
    detail: 'Interpolar el horario en Greenwich (hG) a los minutos de la observación.',
    pages: 30,
  },
  {
    key: 'correcciones-luna',
    title: 'Correcciones de la Luna',
    subtitle: 'Limbo inferior según paralaje horizontal',
    detail: 'Corrección propia de la Luna, que no está en la tabla de estrellas y planetas.',
    pages: 4,
  },
];

function pdfUrl(key) {
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${key}.pdf`;
}

/* ── Lista de tablas ──────────────────────────────────────────────────────── */

function renderList() {
  const listEl = document.getElementById('tables-list');
  if (!listEl) return;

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
  `).join('') + `
    <p class="text-[11px] text-slate-400 text-center pt-3">
      Se abren dentro de la app para que no pierdas de vista el examen.
    </p>
  `;
}

/* ── Visor embebido ──────────────────────────────────────────────────────── */

function renderViewer(key, title) {
  const listEl = document.getElementById('tables-list');
  if (!listEl) return;

  const url = pdfUrl(key);

  listEl.innerHTML = `
    <div class="flex items-center justify-between gap-2 mb-2">
      <button
        type="button"
        data-action="backToTablesList"
        class="text-xs font-bold text-slate-600 hover:text-slate-900 transition flex items-center gap-1"
      >
        ← Volver
      </button>
      <a
        href="${escapeHtml(url)}"
        target="_blank"
        rel="noopener"
        class="text-xs font-bold text-blue-600 hover:text-blue-800 transition"
      >
        Abrir en pestaña ↗
      </a>
    </div>
    <p class="text-xs font-bold text-slate-700 mb-2">${escapeHtml(title)}</p>
    <iframe
      src="${escapeHtml(url)}#view=FitH"
      title="${escapeHtml(title)}"
      class="w-full rounded-lg border border-slate-200 bg-slate-50"
      style="height: 60vh; min-height: 320px;"
    ></iframe>
    <p class="text-[11px] text-slate-400 text-center mt-2">
      Si el visor no carga, usa «Abrir en pestaña».
    </p>
  `;
}

/* ── Acciones públicas ───────────────────────────────────────────────────── */

export function openReferenceTables() {
  const modal = document.getElementById('tables-modal');
  if (!modal) return;
  renderList();
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

export function closeReferenceTables() {
  const modal = document.getElementById('tables-modal');
  if (!modal) return;
  // Vaciar el iframe para detener la carga del PDF
  const listEl = document.getElementById('tables-list');
  if (listEl) listEl.innerHTML = '';
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

/**
 * Muestra una tabla dentro del modal.
 * @param {HTMLElement} el - Botón con data-key y data-title
 */
export function openReferenceTable(el) {
  const key   = el?.dataset?.key;
  const title = el?.dataset?.title || 'Tabla';
  if (!key) return;
  renderViewer(key, title);
}

/**
 * Vuelve a la lista de tablas desde el visor.
 */
export function backToTablesList() {
  renderList();
}
