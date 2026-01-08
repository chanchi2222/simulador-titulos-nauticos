/**
 * js/ui/home.ui.js
 * Lógica para la pantalla de inicio y listado de exámenes.
 */
import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from './toast.ui.js';
import { showPremiumModal } from './modals.ui.js';
import { startTopicPracticeExam } from '../exam.js';

export function initHomeScreen() {
  mutations.setHomeInitialized(true);

  if (!state.ui.filtersInitialized) {
    initFilters();
  }

  buildFilteredExamList();
  renderExamGrid();
  updateHomeDiagnostic();
}

export function updateHomeAuthUI() {
  const loggedUI = document.getElementById('logged-ui');
  const authBtn = document.getElementById('auth-modal-btn');

  if (!loggedUI || !authBtn) return;

  if (state.user.data) {
    // Usuario logueado
    loggedUI.classList.remove('hidden');
    loggedUI.classList.add('flex');
    authBtn.classList.add('hidden');

    const emailEl = document.getElementById('user-display-email');
    if (emailEl) {
      emailEl.textContent =
        state.user.data.nick ||
        state.user.data.email?.split('@')[0];
    }
  } else {
    // Usuario NO logueado
    loggedUI.classList.add('hidden');
    authBtn.classList.remove('hidden');
  }
}

function initFilters() {
  if (state.ui.filtersInitialized) return;

  const years = new Set();
  if (state.exams.allExams) {
      Object.keys(state.exams.allExams).forEach(key => {
        const parts = key.split('-');
        if (parts.length >= 3) years.add(parts[0]);
      });
  }

  const yearSelect = document.getElementById('year-filter');
  if (yearSelect) {
    const currentVal = yearSelect.value;
    let options = '<option value="all">📅 Todos los años</option>';
    [...years].sort().reverse().forEach(year => {
      options += `<option value="${year}">${year}</option>`;
    });
    yearSelect.innerHTML = options;
    if (currentVal && [...years].includes(currentVal)) {
        yearSelect.value = currentVal;
    }
  }
  mutations.setFiltersInitialized(true);
}

function buildFilteredExamList() {
  const region = document.getElementById('region-filter')?.value || 'all';
  const year = document.getElementById('year-filter')?.value || 'all';

  if (!state.exams.allExams) {
      mutations.setFilteredKeys([]);
      return;
  }

  const allKeys = Object.keys(state.exams.allExams).sort().reverse();

  const filtered = allKeys.filter(key => {
    if (key.startsWith('practice') || key.startsWith('mix') || key === 'survival') return false;
    const exam = state.exams.allExams[key];
    if (!exam) return false;
    if (region !== 'all' && exam.region !== region) return false;
    if (year !== 'all' && String(exam.year) !== String(year)) return false;
    return true;
  });

  mutations.setFilteredKeys(filtered);
  mutations.setCurrentExamLimit(6);
}

export function renderExamGrid() {
  const grid = document.getElementById('exam-selection-grid');
  const loadMoreBtn = document.getElementById('load-more-container');
  if (!grid) return;

  grid.innerHTML = '';

  const keys = state.exams.filteredKeys.slice(0, state.ui.currentExamLimit);

  if (keys.length === 0) {
      grid.innerHTML = `<div class="col-span-full text-center text-slate-400 py-8">
        <p>No se encontraron exámenes con estos filtros.</p>
        <button id="clear-filters-btn" class="mt-2 text-blue-500 underline text-sm">Borrar filtros</button>
      </div>`;
      if(loadMoreBtn) loadMoreBtn.classList.add('hidden');
      return;
  }

  keys.forEach(key => {
    const exam = state.exams.allExams[key];
    if (!exam) return;

    const div = document.createElement('div');
    let regionClass = 'region-border-default';
    if (exam.region) {
        const normalizedRegion = exam.region.toLowerCase().replace(/ /g, '-').replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/ú/g, 'u').replace(/ñ/g, 'n');
        regionClass = `region-border-${normalizedRegion}`;
    }

    div.className = `exam-button ${regionClass} group cursor-pointer hover:shadow-md transition-all`;
    div.dataset.examKey = key;
    
    div.innerHTML = `
        <div class="flex flex-col h-full pointer-events-none">
            <span class="text-[10px] uppercase tracking-wider text-gray-400 font-bold mb-1">${exam.region || 'General'} ${exam.year ? `- ${exam.year}` : ''}</span>
            <h3 class="font-bold text-slate-800 flex-1">${exam.title}</h3>
            <div class="mt-3 text-right">
                <span class="text-blue-500 text-xs font-bold group-hover:translate-x-1 transition-transform inline-block">Comenzar →</span>
            </div>
        </div>
    `;
    
    grid.appendChild(div);
  });

  updateLoadMoreButton();
}

export function loadMoreExams() {
  mutations.setCurrentExamLimit(state.ui.currentExamLimit + 6);
  renderExamGrid();
}

function updateLoadMoreButton() {
  const container = document.getElementById('load-more-container');
  if (!container) return;

  const remaining = state.exams.filteredKeys.length - state.ui.currentExamLimit;

  if (remaining > 0) {
    container.classList.remove('hidden');
    const btn = container.querySelector('button');
    if(btn) btn.innerHTML = `🔄 Ver más exámenes (${remaining})`;
  } else {
    container.classList.add('hidden');
  }
}

export function updateHomeDiagnostic() {
  const textEl = document.getElementById('home-diagnostic-text');
  const btnEl = document.getElementById('home-diagnostic-btn'); // Asegúrate que el botón tiene este ID en el HTML
  
  if (!textEl) return;

  // 1. Cargamos datos
  const mastery = state.history.topicMastery || {};
  const failures = state.history.allHistoricalFailures || [];

  // CASO A: Usuario nuevo (Sin datos)
  if (Object.keys(mastery).length === 0 && failures.length === 0) {
      textEl.textContent = "Haz tu primer examen para que pueda analizarte.";
      if(btnEl) {
          btnEl.textContent = "Empezar Test Rápido";
          // Al hacer clic, le llevamos al random test (esto se gestiona en el event listener, o cambiamos el dataset)
          btnEl.dataset.action = "startRandomTest"; 
      }
      return;
  }

  // CASO B: Buscamos el "Talón de Aquiles" (Tema con peor %)
  let worstTopic = null;
  let minScore = 101;

  Object.entries(mastery).forEach(([topic, stats]) => {
      // Solo consideramos temas donde hayas contestado al menos 5 preguntas para que sea fiable
      if (stats.total > 5 && stats.percentage < minScore) {
          minScore = stats.percentage;
          worstTopic = topic;
      }
  });

  // CASO C: Tiene un tema muy flojo (< 50%)
  if (worstTopic && minScore < 50) {
      textEl.innerHTML = `⚠️ Alerta: Tu nivel en <strong>${worstTopic}</strong> es bajo (${minScore}%).`;
      if(btnEl) {
          btnEl.textContent = `Reforzar ${worstTopic}`;
          btnEl.onclick = () => {
              // Truco: Simulamos la selección del tema en el select oculto y lanzamos
              const select = document.getElementById('topic-practice-select');
              if(select) {
                  select.value = worstTopic;
                  startTopicPracticeExam(); // Importada de exam.js
              }
          };
          // Quitamos data-action para que no interfiera el manejador genérico si usamos onclick directo
          btnEl.removeAttribute('data-action'); 
      }
  } 
  // CASO D: Aprueba todo, pero tiene fallos sueltos
  else if (failures.length > 0) {
      textEl.textContent = `Tienes ${failures.length} fallos registrados. Es hora de limpiarlos.`;
      if(btnEl) {
          btnEl.textContent = "Practicar mis fallos";
          btnEl.dataset.action = "startFailurePracticeExam";
          btnEl.onclick = null; // Limpiamos onclick manual
      }
  }
  // CASO E: ¡Es un máquina!
  else {
      textEl.textContent = "¡Estás imparable! Todo al 100%. Mantén la racha.";
      if(btnEl) {
          btnEl.textContent = "Simulacro Examen";
          btnEl.dataset.action = "startNationalMixExam";
      }
  }
}

export function updateRestoreBanner() {
  const banner = document.getElementById('restore-banner');
  if (!banner) return;

  const savedSession = localStorage.getItem('per_exam_session');
  const isExamActive = !!state.exam?.data;

  if (savedSession && !isExamActive) {
    banner.classList.remove('hidden');
    banner.style.display = 'flex';
  } else {
    banner.classList.add('hidden');
    banner.style.display = 'none';
  }
}