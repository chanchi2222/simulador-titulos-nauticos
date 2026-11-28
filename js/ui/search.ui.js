/**
 * js/ui/search.ui.js
 * Búsqueda de preguntas por texto.
 */

import { state } from '../state.js';
import { getSupabase } from '../services/supabaseClient.js';
import { escapeHtml } from '../utils/html.js';
import { showToast } from './toast.ui.js';

let searchTimeout = null;

export function openSearchModal() {
  if (document.getElementById('search-modal')) return;

  const modal = document.createElement('div');
  modal.id = 'search-modal';
  modal.className = 'fixed inset-0 bg-slate-900/80 flex items-start justify-center pt-20 p-4 z-50 backdrop-blur-sm';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Buscar preguntas');
  modal.innerHTML = `
    <div class="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[70vh] flex flex-col overflow-hidden">
      <div class="p-4 border-b border-slate-200">
        <div class="flex items-center gap-2">
          <span class="text-xl">🔍</span>
          <input type="text" id="search-input" placeholder="Buscar preguntas... (ej: luces remolque)"
            class="flex-1 p-2 text-sm outline-none" autofocus>
          <button id="search-close" class="text-slate-400 hover:text-slate-600 text-xl font-bold" aria-label="Cerrar">&times;</button>
        </div>
      </div>
      <div id="search-results" class="overflow-y-auto p-4 flex-1">
        <p class="text-center text-slate-400 text-sm">Escribe al menos 3 caracteres para buscar</p>
      </div>
    </div>`;

  document.body.appendChild(modal);

  const input = modal.querySelector('#search-input');
  input.focus();

  input.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => performSearch(input.value.trim()), 400);
  });

  modal.querySelector('#search-close').addEventListener('click', () => modal.remove());
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  modal.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.remove(); });
}

async function performSearch(query) {
  const results = document.getElementById('search-results');
  if (!results) return;

  if (query.length < 3) {
    results.innerHTML = '<p class="text-center text-slate-400 text-sm">Escribe al menos 3 caracteres para buscar</p>';
    return;
  }

  results.innerHTML = '<p class="text-center text-slate-400 text-sm animate-pulse">Buscando...</p>';

  const supabase = getSupabase();
  const licenseType = state.app.activeLicense || 'PER';

  const { data, error } = await supabase
    .from('questions')
    // correct_option y correct_answer no existen en la BD — solo correct_index
    .select('id, question_text, module, correct_index, image_url')
    .eq('license_type', licenseType)
    .ilike('question_text', `%${query}%`)
    .limit(15);

  if (error) {
    results.innerHTML = '<p class="text-center text-red-500 text-sm">Error buscando</p>';
    return;
  }

  if (!data || data.length === 0) {
    results.innerHTML = `<p class="text-center text-slate-400 text-sm">Sin resultados para "${escapeHtml(query)}"</p>`;
    return;
  }

  results.innerHTML = data.map(q => `
    <div class="p-3 rounded-lg border border-slate-100 mb-2 hover:bg-slate-50 transition">
      <p class="text-sm text-slate-800 font-medium">${escapeHtml(q.question_text || '')}</p>
      <div class="flex items-center gap-2 mt-1">
        <span class="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">${escapeHtml(q.module || 'General')}</span>
        <span class="text-xs text-emerald-600 font-bold">✓ ${(['a','b','c','d'][q.correct_index] || '').toUpperCase()}</span>
        ${q.image_url ? '<span class="text-xs text-slate-400">📷</span>' : ''}
      </div>
    </div>
  `).join('');
}
