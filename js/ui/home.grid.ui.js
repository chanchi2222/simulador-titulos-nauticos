/**
 * js/ui/home.grid.ui.js
 * Grid de exámenes, paginación y filtros combinados.
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { getTopics } from '../config.js';
import { escapeHtml } from '../utils/html.js';
import { logger } from '../utils/logger.js';
import { showExamGridSkeleton } from './skeleton.ui.js';
import { renderNoExamsEmptyState, renderFirstTimeEmptyState } from './emptyStates.ui.js';

let examsPerPage = 6;
let currentExamLimit = examsPerPage;

state.ui = state.ui || {};
state.ui.selectedYear = 'all';
state.ui.selectedRegion = 'all';

function isExamForActiveLicense(exam, activeLicense = state.app.activeLicense || 'PER') {
  return exam?.license_type === activeLicense || (!exam?.license_type && activeLicense === 'PER');
}

export function resetHomeFilters() {
  state.ui.selectedYear = 'all';
  state.ui.selectedRegion = 'all';
  currentExamLimit = examsPerPage;

  const yearSelect = document.getElementById('year-filter');
  if (yearSelect) yearSelect.value = 'all';

  const regionSelect = document.getElementById('region-filter');
  if (regionSelect) regionSelect.value = 'all';
}

const REGION_COLORS = {
  'Andalucía': 'bg-green-100 text-green-700 border-green-200',
  'Cataluña': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'Madrid': 'bg-red-100 text-red-700 border-red-200',
  'Comunidad Valenciana': 'bg-orange-100 text-orange-700 border-orange-200',
  'Galicia': 'bg-blue-100 text-blue-700 border-blue-200',
  'País Vasco': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Islas Baleares': 'bg-purple-100 text-purple-700 border-purple-200',
  'Islas Canarias': 'bg-cyan-100 text-cyan-700 border-cyan-200',
  'Canarias': 'bg-cyan-100 text-cyan-700 border-cyan-200',
  'Asturias': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  'Cantabria': 'bg-sky-100 text-sky-700 border-sky-200',
  'Murcia': 'bg-lime-100 text-lime-700 border-lime-200',
  'Nacional': 'bg-slate-100 text-slate-700 border-slate-200'
};

export function bindHomeFiltersOnce() {
  if (state.ui.filtersInitialized) return;

  const regionSelect = document.getElementById('region-filter');
  if (regionSelect) {
    regionSelect.addEventListener('change', (e) => {
      state.ui.selectedRegion = e.target.value;
      logger.log('📍 Cambio comunidad:', e.target.value);
      currentExamLimit = examsPerPage; // Reset paginación
      applyCombinedFilters();
    });
  }

  const yearSelect = document.getElementById('year-filter');
  if (yearSelect) {
    yearSelect.addEventListener('change', (e) => {
      state.ui.selectedYear = e.target.value;
      logger.log('🟢 Cambio año detectado:', e.target.value);
      currentExamLimit = examsPerPage; // Reset paginación
      applyCombinedFilters();
    });
  }

  mutations.setFiltersInitialized(true);
}

export function populateTopicSelects() {
  const activeLicense = state.app.activeLicense || 'PER';
  const topics = getTopics(activeLicense);

  const topicPractice = document.getElementById('topic-practice-select');
  const topicFilter = document.getElementById('topic-select');

  if (topicPractice) {
    topicPractice.innerHTML =
      '<option value="">Elige un tema...</option>' +
      topics.map(t => `<option value="${t}">${t}</option>`).join('');
  }

  if (topicFilter) {
    topicFilter.innerHTML =
      '<option value="all">📚 Todos los Temas</option>' +
      topics.map(t => `<option value="${t}">${t}</option>`).join('');
  }
}

export function applyCombinedFilters() {
  const year = state.ui?.selectedYear || 'all';
  const region = state.ui?.selectedRegion || 'all';
  const activeLicense = state.app.activeLicense || 'PER';

  const allKeys = Object.keys(state.exams.allExams || {});

  state.exams.filteredKeys = allKeys.filter(key => {
    const exam = state.exams.allExams[key];
    if (!exam) return false;

    const matchLicense = isExamForActiveLicense(exam, activeLicense);
    const matchYear = year === 'all' || String(exam.year) === String(year);
    const normalizedExamRegion = exam.region?.trim() || '';
    const normalizedFilterRegion = region?.trim() || 'all';
    const matchRegion = normalizedFilterRegion === 'all' || normalizedExamRegion === normalizedFilterRegion;

    return matchLicense && matchYear && matchRegion;
  });

  currentExamLimit = examsPerPage;

  logger.log(
    '🧩 Filtros combinados:',
    { license: activeLicense, year, region },
    state.exams.filteredKeys.length
  );

  document.dispatchEvent(new Event('render-exam-grid'));
}

export function populateYearSelect() {
  const yearSelect = document.getElementById('year-filter');
  if (!yearSelect) return;

  const activeLicense = state.app.activeLicense || 'PER';
  const years = new Set();

  // Solo incluir años de la licencia activa
  Object.values(state.exams.allExams || {}).forEach(exam => {
    if (isExamForActiveLicense(exam, activeLicense) && exam.year) {
      years.add(exam.year);
    }
  });

  const sortedYears = Array.from(years).sort((a, b) => b - a);

  yearSelect.innerHTML =
    '<option value="all">📅 Todos los años</option>' +
    sortedYears.map(y => `<option value="${y}">${y}</option>`).join('');
  yearSelect.value = state.ui.selectedYear || 'all';

  logger.log('📅 Selector años poblado para', activeLicense, ':', sortedYears);
}

export function populateRegionSelect() {
  const regionSelect = document.getElementById('region-filter');
  if (!regionSelect) return;

  const activeLicense = state.app.activeLicense || 'PER';
  const regions = new Set();

  Object.values(state.exams.allExams || {}).forEach(exam => {
    if (isExamForActiveLicense(exam, activeLicense) && exam.region) {
      regions.add(exam.region);
    }
  });

  const sortedRegions = Array.from(regions).sort();

  regionSelect.innerHTML =
    '<option value="all">🗺️ Todas las comunidades</option>' +
    sortedRegions.map(r => `<option value="${escapeHtml(r)}">${escapeHtml(r)}</option>`).join('');
  regionSelect.value = state.ui.selectedRegion || 'all';

  logger.log('🗺️ Selector regiones poblado para', activeLicense, ':', sortedRegions);
}

export function refreshHomeForActiveLicense({ resetFilters = false } = {}) {
  if (resetFilters) {
    resetHomeFilters();
  }

  populateTopicSelects();
  populateYearSelect();
  populateRegionSelect();
  applyCombinedFilters();
}

function renderExamGrid() {
  const grid = document.getElementById('exam-selection-grid');
  if (!grid) return;

  // Si aún no hay exámenes cargados, mostrar skeleton
  if (!state.exams.allExams || Object.keys(state.exams.allExams).length === 0) {
    showExamGridSkeleton(6);
    return;
  }

  grid.innerHTML = '';

  const keys = state.exams.filteredKeys || [];

  keys.sort((a, b) => {
    const yearA = state.exams.allExams[a]?.year || 0;
    const yearB = state.exams.allExams[b]?.year || 0;
    return yearB - yearA;
  });

  if (!keys.length) {
    // Verificar si es la primera vez del usuario
    const hasHistory = state.history?.examHistoryCache?.length > 0;

    if (!hasHistory && Object.keys(state.exams.allExams || {}).length === 0) {
      // Primera vez - mostrar onboarding visual
      renderFirstTimeEmptyState('exam-selection-grid');
    } else {
      // Solo filtros sin resultados
      renderNoExamsEmptyState('exam-selection-grid');
    }

    document.getElementById('load-more-container')?.classList.add('hidden');
    return;
  }

  const keysToShow = keys.slice(0, currentExamLimit);

  keysToShow.forEach((key) => {
    const exam = state.exams.allExams[key];
    if (!exam) return;

    const btn = document.createElement('button');
    btn.classList.add('animate-fade-in', 'opacity-0', 'translate-y-2');

    const delay = keysToShow.indexOf(key) * 40;
    setTimeout(() => btn.classList.remove('opacity-0', 'translate-y-2'), delay);

    const regionCss = REGION_COLORS[exam.region] || REGION_COLORS['Nacional'];

    btn.className = `
      exam-button rounded-lg p-4 text-left border
      hover:shadow-md transition
      ${regionCss}
    `;

    btn.dataset.examKey = key;

    btn.innerHTML = `
      <div class="font-bold">${escapeHtml(exam.title)}</div>
      <div class="text-xs opacity-80">
        ${escapeHtml(exam.region)} · ${escapeHtml(exam.year)}
      </div>
    `;

    grid.appendChild(btn);
  });

  const loadMore = document.getElementById('load-more-container');
  if (loadMore) {
    if (keys.length > currentExamLimit) {
      loadMore.classList.remove('hidden');
    } else {
      loadMore.classList.add('hidden');
    }
  }
}

document.addEventListener('render-exam-grid', renderExamGrid);

export function loadMoreExams() {
  currentExamLimit += examsPerPage;
  renderExamGrid();
}
