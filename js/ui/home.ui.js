/**
 * js/ui/home.ui.js
 * Lógica del HOME (pantalla principal)
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from './toast.ui.js';
import { AccessService } from '../services/access.service.js';
import { DiagnosticService } from '../services/diagnostic.service.js';
import { PER_TOPICS } from '../config.js';
import { getSupabase } from '../services/supabaseClient.js';
import { openPredictionModal } from './modals.ui.js';


let examsPerPage = 6;
let currentExamLimit = examsPerPage;

// =======================================================
// ESTADO UI (FILTROS HOME)
// =======================================================
state.ui = state.ui || {};
state.ui.selectedYear = 'all';
state.ui.selectedRegion = 'all';

// =======================================================
// COLORES POR COMUNIDAD
// =======================================================
const REGION_COLORS = {
  'Andalucía': 'bg-green-100 text-green-700 border-green-200',
  'Cataluña': 'bg-yellow-100 text-yellow-800 border-yellow-200',
  'Madrid': 'bg-red-100 text-red-700 border-red-200',
  'Comunidad Valenciana': 'bg-orange-100 text-orange-700 border-orange-200',
  'Galicia': 'bg-blue-100 text-blue-700 border-blue-200',
  'País Vasco': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  'Islas Baleares': 'bg-purple-100 text-purple-700 border-purple-200',
  'Islas Canarias': 'bg-cyan-100 text-cyan-700 border-cyan-200',
  'Asturias': 'bg-indigo-100 text-indigo-700 border-indigo-200',
  'Cantabria': 'bg-sky-100 text-sky-700 border-sky-200',
  'Murcia': 'bg-lime-100 text-lime-700 border-lime-200',
  'Nacional': 'bg-slate-100 text-slate-700 border-slate-200'
};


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

function regionClass(region = '') {
  return 'region-' + region
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // quitar acentos
    .replace(/\s+/g, '-');
}


// =======================================================
// UI LOGIN / LOGOUT (HEADER)
// =======================================================
export function updateHomeAuthUI() {
  const loggedUI = document.getElementById('logged-ui');
  const authBtn = document.getElementById('auth-modal-btn');
  const emailEl = document.getElementById('user-display-email');
  const subStatus = document.getElementById('subscription-status');
  const goPremiumBtn = document.getElementById('go-premium-btn');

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

    // UI Premium
    if (state.user.isPremium) {
        if(subStatus) subStatus.classList.remove('hidden');
        if(goPremiumBtn) goPremiumBtn.classList.add('hidden');
    } else {
        if(subStatus) subStatus.classList.add('hidden');
        if(goPremiumBtn) goPremiumBtn.classList.remove('hidden');
    }

  } else {
    // Usuario NO logueado
    loggedUI.classList.add('hidden');
    authBtn.classList.remove('hidden');
    if(subStatus) subStatus.classList.add('hidden');
    if(goPremiumBtn) goPremiumBtn.classList.remove('hidden');
  }
  
  // Actualizar barra de límites (naranja)
  AccessService.updateDailyLimitUI();
}

// =======================================================
// BANNER DE PRUEBA (TRIAL)
// =======================================================
export function updateTrialBannerUI() {
    const banner = document.getElementById('trial-banner');
    const countdownEl = document.getElementById('trial-countdown');

    if (!banner || !countdownEl) return;

    if (state.user.isTrialActive) {
        banner.classList.remove('hidden');
        // Mostramos días si es más de 24h, si no, horas.
        const displayTime = state.user.trialHoursLeft > 24 ? `${Math.ceil(state.user.trialHoursLeft / 24)} días` : `${state.user.trialHoursLeft}h`;
        countdownEl.textContent = displayTime;
    } else {
        banner.classList.add('hidden');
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
// CONTADOR VIP
// =======================================================
export function updateVipCounter() {
  const count = state.history.vipReview?.starredIds?.length || 0;
  const el = document.getElementById('saved-count-btn');
  if (el) el.textContent = count;
}

// =======================================================
// DIAGNÓSTICO INTELIGENTE UI
// =======================================================
function updateDiagnosticUI() {
    const textEl = document.getElementById('home-diagnostic-text');
    const actionTextEl = document.getElementById('home-diagnostic-action-text');
    const actionButton = document.getElementById('home-diagnostic-button');

    if (!textEl || !actionTextEl || !actionButton) return;

    const diagnosis = DiagnosticService.analyze();
    textEl.textContent = diagnosis.message;

    if (diagnosis.ready && diagnosis.recommendedAction) {
        actionTextEl.innerHTML = diagnosis.actionMessage;
        actionButton.classList.remove('hidden');

        // Limpiar atributos de datos previos para evitar conflictos
        Object.keys(actionButton.dataset).forEach(key => {
            if (key !== 'action') delete actionButton.dataset[key];
        });

        const action = diagnosis.recommendedAction;

        if (action.type === 'topic_practice') {
            actionButton.textContent = `Practicar ${action.params.topic}`;
            actionButton.dataset.action = 'startTopicPracticeExam';
            actionButton.dataset.topic = action.params.topic;
            actionButton.dataset.limit = action.params.limit;
            actionButton.dataset.mode = action.params.mode;
        } else if (action.type === 'smart_repetition') {
            actionButton.textContent = 'Repetición Inteligente';
            actionButton.dataset.action = 'startSmartRepetition';
        } else if (action.type === 'random_test') {
            actionButton.textContent = 'Test Aleatorio';
            actionButton.dataset.action = 'startRandomTest';
            actionButton.dataset.count = action.params.count;
        }
    } else {
        actionButton.classList.add('hidden');
        actionTextEl.textContent = '';
    }
}

// =======================================================
// CONTADOR GRADUADOS (PATRONES TITULADOS)
// =======================================================
function updateGraduateCount() {
  const el = document.getElementById('graduates-count');
  const modalEl = document.getElementById('graduate-modal-count');
  
  // Base histórica para motivar (simula comunidad)
  let total = 1240; 

  const supabase = getSupabase();
  if (supabase) {
      supabase.from('exam_results')
        .select('*', { count: 'exact', head: true })
        .gte('score', 32) // Aprobados reales
        .then(({ count }) => {
            if (count) total += count;
            if (el) el.textContent = total;
            if (modalEl) modalEl.textContent = total;
        });
  }
  
  // Valor inicial
  if (el) el.textContent = total;
  if (modalEl) modalEl.textContent = total;
}

// =======================================================
// UI RACHA (STREAK)
// =======================================================
export function updateStreakUI() {
  const el = document.getElementById('streak-status');
  const countEl = document.getElementById('streak-count-display');
  
  if (!el || !countEl) return;
  const count = state.user.streak?.count || 0;

  if (count > 0) {
    el.classList.remove('hidden');
    countEl.textContent = count;
  } else {
    el.classList.add('hidden');
  }
}

// =======================================================
// INICIALIZAR HOME
// =======================================================
export function initHomeScreen() {

  // 1️⃣ Rellenar temas
  populateTopicSelects();
  updateVipCounter();
  updateDiagnosticUI();
  updateGraduateCount();
  updateStreakUI(); // 👈 Actualizar racha

  // 4️⃣ ONBOARDING INTELIGENTE
  // Si no hay historial, mostramos los pasos iniciales
  const history = state.history.examHistoryCache || [];
  if (history.length === 0) {
      document.getElementById('onboarding-steps')?.classList.remove('hidden');
  } else {
      document.getElementById('onboarding-steps')?.classList.add('hidden');
  }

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
}

// =======================================================
// GRID DE EXÁMENES
// =======================================================
function renderExamGrid() {
  const grid = document.getElementById('exam-selection-grid');
  if (!grid) return;

  grid.innerHTML = '';

  // ✅ ÚNICA fuente de verdad
  const keys = state.exams.filteredKeys || [];

  // 📅 Ordenar por año descendente
keys.sort((a, b) => {
  const yearA = state.exams.allExams[a]?.year || 0;
  const yearB = state.exams.allExams[b]?.year || 0;
  return yearB - yearA;
});


  if (!keys.length) {
    grid.innerHTML = `
      <div class="text-center text-slate-400 py-10">
        No hay exámenes disponibles
      </div>
    `;

    document
      .getElementById('load-more-container')
      ?.classList.add('hidden');

    return;
  }

  const keysToShow = keys.slice(0, currentExamLimit);

  keysToShow.forEach((key) => {
    const exam = state.exams.allExams[key];
    if (!exam) return;

    const btn = document.createElement('button');

    btn.classList.add(
  'animate-fade-in',
  'opacity-0',
  'translate-y-2'
);

const delay = keysToShow.indexOf(key) * 40;

setTimeout(() => {
  btn.classList.remove('opacity-0', 'translate-y-2');
}, delay);


    const regionClass =
      REGION_COLORS[exam.region] ||
      REGION_COLORS['Nacional'];

    btn.className = `
      exam-button rounded-lg p-4 text-left border
      hover:shadow-md transition
      ${regionClass}
    `;

    btn.dataset.examKey = key;

    btn.innerHTML = `
      <div class="font-bold">${exam.title}</div>
      <div class="text-xs opacity-80">
        ${exam.region} · ${exam.year}
      </div>
    `;

    grid.appendChild(btn);
  });

  // 🔗 FILTRO POR COMUNIDAD
const regionSelect = document.getElementById('region-filter');
if (regionSelect) {
  regionSelect.addEventListener('change', (e) => {
    const region = e.target.value;
    state.ui.selectedRegion = region;
    console.log('📍 Cambio comunidad:', region);
    applyCombinedFilters();
  });
}

// 🔗 FILTRO POR AÑO
const yearSelect = document.getElementById('year-filter');
if (yearSelect) {
  yearSelect.addEventListener('change', (e) => {
    const year = e.target.value;
    state.ui.selectedYear = year;
    console.log('🟢 Cambio año detectado:', year);
    applyCombinedFilters();
  });
}


  // 🔄 Botón "Ver más"
  const loadMore = document.getElementById('load-more-container');
  if (loadMore) {
    if (keys.length > currentExamLimit) {
      loadMore.classList.remove('hidden');
    } else {
      loadMore.classList.add('hidden');
    }
  }
}




// =======================================================
// EVENTO EXTERNO PARA RE-RENDER
// =======================================================
document.addEventListener('render-exam-grid', renderExamGrid);


export function loadMoreExams() {
  currentExamLimit += examsPerPage;
  renderExamGrid();
}

// =======================================================
// FILTRO POR AÑO (SELECT)
// =======================================================

function applyCombinedFilters() {
  const year = state.ui?.selectedYear || 'all';
  const region = state.ui?.selectedRegion || 'all';

  const allKeys = Object.keys(state.exams.allExams || {});

  state.exams.filteredKeys = allKeys.filter(key => {
    const exam = state.exams.allExams[key];
    if (!exam) return false;

    const matchYear =
      year === 'all' || String(exam.year) === String(year);

    const matchRegion =
      region === 'all' || exam.region === region;

    return matchYear && matchRegion;
  });

  // 🔁 reset paginación
  currentExamLimit = examsPerPage;

  console.log(
    '🧩 Filtros combinados:',
    { year, region },
    state.exams.filteredKeys.length
  );

  document.dispatchEvent(new Event('render-exam-grid'));
}

export function populateYearSelect() {
  const yearSelect = document.getElementById('year-filter');
  if (!yearSelect) return;

  const years = new Set();

  Object.values(state.exams.allExams || {}).forEach(exam => {
    if (exam.year) {
      years.add(exam.year);
    }
  });

  const sortedYears = Array.from(years).sort((a, b) => b - a);

  yearSelect.innerHTML =
    '<option value="all">📅 Todos los años</option>' +
    sortedYears.map(y => `<option value="${y}">${y}</option>`).join('');

  console.log('📅 Selector años poblado:', sortedYears);
}

export function handleApprovalPrediction() {
    AccessService.executeProtectedAction('approval_prediction', () => {
        const result = DiagnosticService.calculateApprovalProbability();
        
        if (!result.ready) {
            showToast(result.msg, "info");
            // No lanzamos error para no contar como "uso" si no hay datos
            return;
        }
        
        openPredictionModal(result);
    });
}
