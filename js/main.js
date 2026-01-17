/**
 * js/main.js
 * Arranque estable de la aplicación
 */

import { state } from './state.js';
import { mutations } from './state/mutations.js';
import { getSupabase } from './services/supabaseClient.js';
import { AccessService } from './services/access.service.js';
import { loadUserHistorySafe } from './services/userHistory.service.js';

import { initHomeScreen, updateTrialBannerUI } from './ui/home.ui.js';
import { startExam } from './exam.js';
import { showToast } from './ui/toast.ui.js';
import { bindGlobalActions } from './ui/bindActions.js';
import { updateHomeAuthUI } from './ui/home.ui.js';
import { openAuthModal } from './ui/modals.ui.js';
import { populateYearSelect } from './ui/home.ui.js';
import { openWelcomeModal } from './ui/modals.ui.js';
import { showHomeScreen } from './ui/navigation.ui.js';

// ---------------------------------
// SUPABASE
// ---------------------------------
const supabase = getSupabase();

// ---------------------------------
// UI HELPERS
// ---------------------------------
function hideLoader() {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.add('hidden');
}

/**
 * Comprueba si el usuario está en su periodo de prueba de 3 días.
 * @param {object} user - El objeto de usuario de Supabase.
 */
function checkTrialStatus(user) {
    if (!user || !user.created_at || state.user.isPremium) {
        mutations.setTrialActive(false);
        return;
    }

    const TRIAL_DURATION_MS = 24 * 60 * 60 * 1000; // 24 horas
    const registrationDate = new Date(user.created_at).getTime();
    const now = Date.now();
    const trialEndDate = registrationDate + TRIAL_DURATION_MS;

    if (now < trialEndDate) {
        const timeLeftMs = trialEndDate - now;
        const hoursLeft = Math.ceil(timeLeftMs / (1000 * 60 * 60));
        mutations.setTrialActive(true, hoursLeft);
    } else {
        mutations.setTrialActive(false);
    }
}

// ---------------------------------
// EXÁMENES
// ---------------------------------
async function fetchExamsFromSupabase() {
  if (!supabase) return;

  try {
    const { data, error } = await supabase
      .from('exams')
      .select('id, title, region, year, month, pdf_url')
      .eq('is_active', true);

    if (error) throw error;
    if (!data) return;

    const exams = {};
    data.forEach(ex => {
      const key = `${ex.year}-${ex.region}-${ex.id}`;
      exams[key] = {
        db_id: ex.id,
        title: ex.title,
        region: ex.region,
        year: ex.year,
        pdfUrl: ex.pdf_url,
        questions: [],
      };
    });

    // ✅ AQUÍ YA EXISTEN LOS EXÁMENES
    mutations.setAllExams(exams);
    state.exams.filteredKeys = Object.keys(exams);

    console.log('📚 Exámenes cargados:', Object.keys(exams).length);

    populateYearSelect();

    // 🔄 Render del grid
    document.dispatchEvent(new Event('render-exam-grid'));

  } catch (err) {
    console.error('❌ Error cargando exámenes:', err);
  }
}


// ---------------------------------
// ARRANQUE PRINCIPAL
// ---------------------------------
async function initApp() {
  console.log('🚀 initApp (estable)');

  // Estado base limpio
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);
  mutations.loadVipFromStorage();
  AccessService.loadDailyUsage();

  // Failsafe loader (nunca bloquea)
  setTimeout(() => {
    hideLoader();
    showHomeScreen();
  }, 3000);

  // ---------------------------------
  // 1️⃣ RESTAURAR SESIÓN (CLAVE)
  // ---------------------------------
  try {
    const { data: { session } } = await supabase.auth.getSession();
    console.log('🔄 sesión restaurada', session);

    if (session?.user) {
      mutations.setUser({
        id: session.user.id,
        email: session.user.email,
      });

      // Historial SOLO si hay usuario
      await loadUserHistorySafe(session.user.id);

      checkTrialStatus(session.user);
      updateTrialBannerUI();
    } else {
      mutations.setUser(null);
    }
    updateHomeAuthUI();
  } catch (e) {
    console.warn('⚠️ No se pudo restaurar sesión', e);
  }

  // ---------------------------------
  // 2️⃣ ESCUCHAR CAMBIOS DE AUTH
  // ---------------------------------
  supabase.auth.onAuthStateChange(async (_event, session) => {
  console.log('🔔 auth change', _event, session);

  if (session?.user) {
    // LOGIN
    mutations.setUser({
      id: session.user.id,
      email: session.user.email,
    });
    
    checkTrialStatus(session.user);
    updateTrialBannerUI();
  } else {
    // LOGOUT
    mutations.setUser(null);
    mutations.setUserPremium(false);
    mutations.setTrialActive(false);
  }

  // 🔑 Actualiza SIEMPRE el header
  updateHomeAuthUI();

  // 🔔 SI SE HA CERRADO SESIÓN → ABRIR LOGIN
  if (_event === 'SIGNED_OUT') {
    openAuthModal('login');
  }
});


  // ---------------------------------
  // 3️⃣ CARGAR HOME
  // ---------------------------------
  await fetchExamsFromSupabase();
  initHomeScreen();

  // Click en tarjetas de examen
  const grid = document.getElementById('exam-selection-grid');
  if (grid) {
    grid.addEventListener('click', (e) => {
      const card = e.target.closest('.exam-button');
      if (!card) return;

      const examKey = card.dataset.examKey;
      if (examKey) startExam(examKey);
    });
  }

  // Acciones globales (data-action)
  bindGlobalActions();

  // 🔄 Scroll Listener para botón "Volver arriba"
  const backToTop = document.getElementById('back-to-top');
  if (backToTop) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 300) backToTop.classList.add('show');
      else backToTop.classList.remove('show');
    });
  }

  hideLoader();
  showHomeScreen();

  // 🆕 BIENVENIDA AUTOMÁTICA
  if (!localStorage.getItem('welcome_seen_v1')) {
      openWelcomeModal();
      localStorage.setItem('welcome_seen_v1', 'true');
  }
}

// ---------------------------------
// DOM READY (UNA SOLA VEZ)
// ---------------------------------
document.addEventListener('DOMContentLoaded', initApp);
