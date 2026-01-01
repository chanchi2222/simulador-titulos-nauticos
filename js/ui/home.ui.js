import { state } from '../state.js';
import { showToast } from './toast.ui.js';
import { showPremiumModal } from './modals.ui.js';

export function initHomeScreen() {
  if (state.ui.homeInitialized) return;

  state.ui.homeInitialized = true;

  initFilters();
  buildFilteredExamList();
  renderExamGrid();
  updateHomeDiagnostic();
}

function initFilters() {
  if (state.ui.filtersInitialized) return;

  const years = new Set();

  Object.keys(window.ALL_EXAMS).forEach(key => {
    const parts = key.split('-');
    if (parts.length >= 3) years.add(parts[0]);
  });

  const yearSelect = document.getElementById('year-filter');
  if (yearSelect) {
    yearSelect.innerHTML = '<option value="all">📅 Todos los años</option>';
    [...years].sort().reverse().forEach(year => {
      yearSelect.innerHTML += `<option value="${year}">${year}</option>`;
    });
  }

  state.ui.filtersInitialized = true;
}

function buildFilteredExamList() {
  const region = document.getElementById('region-filter')?.value || 'all';
  const year = document.getElementById('year-filter')?.value || 'all';

  const allKeys = Object.keys(window.ALL_EXAMS).sort().reverse();

  state.ui.filteredKeys = allKeys.filter(key => {
    if (
      key.startsWith('practice') ||
      key.startsWith('mix') ||
      key === 'survival'
    ) return false;

    const exam = window.ALL_EXAMS[key];
    if (!exam) return false;

    if (region !== 'all' && exam.region !== region) return false;
    if (year !== 'all' && exam.year !== year) return false;

    return true;
  });

  state.ui.currentExamLimit = 6;
}

export function renderExamGrid() {
  const grid = document.getElementById('exam-selection-grid');
  if (!grid) return;

  grid.innerHTML = '';

  const keys = state.ui.filteredKeys.slice(0, state.ui.currentExamLimit);

  keys.forEach(key => {
    const exam = window.ALL_EXAMS[key];
    if (!exam) return;

    const card = document.createElement('div');
    card.className = 'exam-button';

    card.innerHTML = `
      <div>
        <span class="exam-region-badge">${exam.region || 'General'}</span>
        <h3 class="font-bold">${exam.title}</h3>
        <p class="text-sm text-gray-500">Tocar para descargar</p>
      </div>
      <div class="text-right text-blue-600 font-bold">
        Comenzar →
      </div>
    `;

    card.onclick = () => window.startExam(key);
    grid.appendChild(card);
  });

  updateLoadMoreButton();
}

export function loadMoreExams() {
  state.ui.currentExamLimit += 6;
  renderExamGrid();
}

function updateLoadMoreButton() {
  const container = document.getElementById('load-more-container');
  if (!container) return;

  const remaining =
    state.ui.filteredKeys.length - state.ui.currentExamLimit;

  if (remaining > 0) {
    container.classList.remove('hidden');
    container.innerHTML = `
      <button onclick="loadMoreExams()">
        🔄 Ver más exámenes (${remaining})
      </button>
    `;
  } else {
    container.classList.add('hidden');
  }
}

function updateHomeDiagnostic() {
  if (!window.getFailureStats) return;

  const { total } = window.getFailureStats();

  const text = document.getElementById('home-diagnostic-text');
  const btn = document.getElementById('home-diagnostic-btn');

  if (!text || !btn) return;

  if (total > 0) {
    text.textContent = `${total} fallos detectados`;

    btn.disabled = false;
    btn.textContent =
      state.user.isPremium || state.user.isTrialActive
        ? 'Practicar mis fallos'
        : 'Hazte Premium';

  } else {
    text.textContent = 'Aún no tienes fallos registrados';
    btn.disabled = true;
    btn.textContent = 'Diagnóstico inactivo';
  }
}

