/**
 * js/ui/home.ui.js
 * Lógica del HOME (pantalla principal)
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from './toast.ui.js';

// =======================================================
// TEMAS PER (DEBEN IR ARRIBA DEL ARCHIVO)
// =======================================================
const PER_TOPICS = [
  "Nomenclatura náutica",
  "Elementos de amarre y fondeo",
  "Seguridad",
  "Legislación",
  "Balizamiento",
  "Reglamento (RIPA)",
  "Maniobra",
  "Emergencias en el mar",
  "Meteorología",
  "Teoría de la navegación",
  "Carta de navegación"
];

// =======================================================
// RELLENAR SELECTS DE TEMAS
// =======================================================
function populateTopicSelects() {
  const topicPractice = document.getElementById('topic-practice-select');
  const topicFilter = document.getElementById('topic-select');

  if (topicPractice) {
    topicPractice.innerHTML =
      '<option value="">Elige un tema...</option>' +
      PER_TOPICS.map(t => `<option value="${t}">${t}</option>`).join('');
  }

  if (topicFilter) {
    topicFilter.innerHTML =
      '<option value="all">📚 Todos los Temas</option>' +
      PER_TOPICS.map(t => `<option value="${t}">${t}</option>`).join('');
  }
}

// =======================================================
// UI LOGIN / LOGOUT (HEADER)
// =======================================================
export function updateHomeAuthUI() {
  const loggedUI = document.getElementById('logged-ui');
  const authBtn = document.getElementById('auth-modal-btn');
  const emailEl = document.getElementById('user-display-email');

  if (!loggedUI || !authBtn) return;

  if (state.user?.data) {
    // Usuario logueado
    loggedUI.classList.remove('hidden');
    loggedUI.classList.add('flex');
    authBtn.classList.add('hidden');

    if (emailEl) {
      emailEl.textContent =
        state.user.data.nick ||
        state.user.data.email?.split('@')[0] ||
        'Usuario';
    }
  } else {
    // Usuario NO logueado
    loggedUI.classList.add('hidden');
    authBtn.classList.remove('hidden');
  }
}

// =======================================================
// BANNER RESTAURAR SESIÓN
// =======================================================
export function updateRestoreBanner() {
  const banner = document.getElementById('restore-banner');
  if (!banner) return;

  const saved = localStorage.getItem('per_exam_session');

  if (saved) {
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}



// =======================================================
// INICIALIZAR HOME
// =======================================================
export function initHomeScreen() {
  // 1️⃣ Rellenar temas
  populateTopicSelects();

  // 2️⃣ Habilitar / deshabilitar botón de práctica por tema
  const topicSelect = document.getElementById('topic-practice-select');
  const topicBtn = document.getElementById('topic-btn');

  if (topicSelect && topicBtn) {
    topicBtn.disabled = topicSelect.value === '';

    topicSelect.addEventListener('change', (e) => {
      topicBtn.disabled = e.target.value === '';
    });
  }

  // 3️⃣ Render de exámenes (si existen)
  renderExamGrid();
}

// =======================================================
// GRID DE EXÁMENES
// =======================================================
function renderExamGrid() {
  const grid = document.getElementById('exam-selection-grid');
  if (!grid) return;

  grid.innerHTML = '';

  const keys = state.exams?.filteredKeys || [];
  if (keys.length === 0) {
    grid.innerHTML = `
      <div class="text-center text-slate-400 py-10">
        No hay exámenes disponibles
      </div>
    `;
    return;
  }

  keys.forEach((key) => {
    const exam = state.exams.allExams[key];
    if (!exam) return;

    const btn = document.createElement('button');
    btn.className = 'exam-button bg-white border border-slate-200 rounded-lg p-4 text-left hover:shadow-md transition';
    btn.dataset.examKey = key;

    btn.innerHTML = `
      <div class="font-bold text-slate-800">${exam.title}</div>
      <div class="text-xs text-slate-500">${exam.region} · ${exam.year}</div>
    `;

    grid.appendChild(btn);
  });
}

// =======================================================
// EVENTO EXTERNO PARA RE-RENDER
// =======================================================
document.addEventListener('render-exam-grid', renderExamGrid);
