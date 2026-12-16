/**
 * js/main.js
 * Arranque estable de la aplicación
 */

import { state } from './state.js';
import { mutations } from './state/mutations.js';
import { getSupabase } from './services/supabaseClient.js';
import { AccessService } from './services/access.service.js';
import { loadUserHistorySafe } from './services/userHistory.service.js';

import { initHomeScreen, updateTrialBannerUI, updateDailyGoalBanner } from './ui/home.ui.js';
import { refreshHomeForActiveLicense } from './ui/home.grid.ui.js';
import { startExam, startRandomTest, startSurvivalMode } from './exam.js';
import { showToast } from './ui/toast.ui.js';
import { bindGlobalActions } from './ui/bindActions.js';
import { updateHomeAuthUI } from './ui/home.ui.js';
import { openAuthModal } from './ui/modals.ui.js';
import { openWelcomeModal } from './ui/modals.ui.js';
import { showHomeScreen } from './ui/navigation.ui.js';
import { logger } from './utils/logger.js';
import { resolveExamLicenseType } from './config.js';
import confetti from 'canvas-confetti';
import { initLicenseSelector, renderLicenseSelector } from './ui/licenseSelector.ui.js';
import { initButtonEnhancer, addShakeAnimation } from './ui/interactions.ui.js';
import { PWAService } from './services/pwa.service.js';
import { ThemeService } from './services/theme.service.js';
import { renderCountdown } from './ui/countdown.ui.js';
import { renderStudyPlan } from './ui/studyPlan.ui.js';
import { showWeeklyReportIfNeeded } from './ui/weeklyReport.ui.js';
import { AchievementsService } from './services/achievements.service.js';
import { NotificationService } from './services/notifications.service.js';
import { QuestionService } from './services/questions.service.js';
import { ErrorReporting } from './services/errorReporting.service.js';
import { track, trackDailyReturn } from './utils/analytics.js';

// ---------------------------------
// SUPABASE
// ---------------------------------
const supabase = getSupabase();

// 🚨 Errores a Supabase (antes de cualquier otra cosa)
ErrorReporting.init();
// 📅 Visita del día para el embudo
trackDailyReturn();

// ---------------------------------
// UI HELPERS
// ---------------------------------
function hideLoader() {
  const overlay = document.getElementById('loading-overlay');
  if (overlay) overlay.classList.add('hidden');
}

/**
 * Detecta retornos desde Stripe Checkout (?payment=success|cancelled)
 * y muestra el feedback apropiado limpiando la URL.
 */
function handlePaymentRedirect() {
  const params = new URLSearchParams(window.location.search);
  const paymentStatus = params.get('payment');

  if (!paymentStatus) return;

  // Limpiar la URL sin recargar la página
  const cleanUrl = window.location.pathname;
  window.history.replaceState({}, '', cleanUrl);

  if (paymentStatus === 'success') {
    // Lanzar confeti y toast de éxito
    setTimeout(() => {
      showToast('🎉 ¡Pago completado! Tu cuenta PRO se activará en breves momentos.', 'success', 8000);
      try {
        confetti({ particleCount: 200, spread: 80, origin: { y: 0.5 }, zIndex: 9999 });
      } catch (_) { /* confetti puede no estar disponible en todos los contextos */ }
    }, 1500);
  } else if (paymentStatus === 'cancelled') {
    setTimeout(() => {
      showToast('Pago cancelado. Puedes intentarlo de nuevo cuando quieras.', 'info', 5000);
    }, 1000);
  }
}

/**
 * Comprueba si el usuario está en su periodo de prueba de 3 días.
 * @param {object} user - El objeto de usuario de Supabase.
 */
function checkTrialStatus(user) {
  if (!user || !user.created_at || state.user.isPremium || state.user.isAdmin) {
    mutations.setTrialActive(false);
    return;
  }

  const TRIAL_DURATION_MS = 3 * 24 * 60 * 60 * 1000; // 3 días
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
  if (!supabase) {
    return;
  }

  try {
    const { data, error } = await supabase
      .from('exams')
      // license incluido para usarlo como fallback en resolveExamLicenseType
      .select('id, title, region, year, month, pdf_url, solutions_url, pdf_url_navigation, solutions_url_navigation, license_type, license')
      .eq('is_active', true);

    if (error) throw error;
    if (!data) {
      return;
    }

    const exams = {};
    data.forEach(ex => {
      const key = `${ex.year}-${ex.region}-${ex.id}`;
      const licenseType = resolveExamLicenseType(ex);
      exams[key] = {
        db_id: ex.id,
        title: ex.title,
        region: ex.region,
        year: ex.year,
        license_type: licenseType,
        // Documentos oficiales: los cuatro campos se mantienen independientes.
        pdfUrl: ex.pdf_url || null,
        solutionsUrl: ex.solutions_url || null,
        pdfUrlNavigation: ex.pdf_url_navigation || null,
        solutionsUrlNavigation: ex.solutions_url_navigation || null,
        questions: [],
      };
    });

    // ✅ AQUÍ YA EXISTEN LOS EXÁMENES
    mutations.setAllExams(exams);

    logger.log('📚 Exámenes cargados:', Object.keys(exams).length);

  } catch (err) {
    logger.error('❌ Error cargando exámenes:', err);
  }
}


/**
 * Atajos de la PWA (definidos en vite.config.js):
 *   /?action=random   → test aleatorio
 *   /?action=survival → modo supervivencia
 */
function handleShortcutAction() {
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (!action) return;

  window.history.replaceState({}, '', window.location.pathname);

  setTimeout(() => {
    if (action === 'random') startRandomTest();
    else if (action === 'survival') startSurvivalMode();
  }, 0);
}

// ---------------------------------
// ARRANQUE PRINCIPAL
// ---------------------------------
async function initApp() {
  logger.log('🚀 initApp (estable)');

  // 💳 Detectar retorno desde Stripe antes de nada
  handlePaymentRedirect();

  // Estado base limpio
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);
  mutations.loadVipFromStorage();
  AccessService.loadDailyUsage();

  // Inicializar selector de licencia
  initLicenseSelector();

  // Failsafe loader: se cancela si initApp termina antes de 3s
  const loaderFailsafe = setTimeout(() => {
    hideLoader();
    showHomeScreen();
    // Si el failsafe se activa y no hay usuario, forzar login
    if (!state.user?.data?.id) {
      openAuthModal('login', true);
    }
  }, 3000);

  // ---------------------------------
  // 1️⃣ RESTAURAR SESIÓN (CLAVE)
  // ---------------------------------
  try {
    const { data: { session } } = await supabase.auth.getSession();
    logger.log('🔄 sesión restaurada', session?.user?.email ?? 'ninguna');

    if (session?.user) {
      mutations.setUser({
        id: session.user.id,
        email: session.user.email,
      });

      // Historial SOLO si hay usuario
      await loadUserHistorySafe(session.user.id);
      // 🔒 Sincronizar uso diario con el servidor para evitar bypass de límites
      await AccessService.syncServerUsage();
      AchievementsService.checkAndUnlock();
      NotificationService.requestPermission().then(() => {
        NotificationService.scheduleStreakReminder();
      });

      checkTrialStatus(session.user);
      updateTrialBannerUI();
    } else {
      mutations.setUser(null);
      mutations.setUserPremium(false);
      mutations.setUserAdmin(false);
      // 🔐 Sin sesión → forzar login obligatorio (no se puede cerrar el modal)
      openAuthModal('login', true);
    }
    updateHomeAuthUI();
  } catch (e) {
    logger.warn('⚠️ No se pudo restaurar sesión', e);
  }

  // ---------------------------------
  // 2️⃣ ESCUCHAR CAMBIOS DE AUTH
  // ---------------------------------
  let lastUserId = null; // ❤️ Esta pequeña variable salva la app

  supabase.auth.onAuthStateChange(async (_event, session) => {
    logger.log('🔔 auth change', _event, session?.user?.email ?? 'sin sesión');

    if (session?.user) {
      // 🔥 LA MAGIA: Solo recargamos la app entera si es un usuario NUEVO o acaba de entrar
      if (lastUserId !== session.user.id) {
        lastUserId = session.user.id; // Nos lo guardamos para que no vuelva a molestar

        mutations.setUser({
          id: session.user.id,
          email: session.user.email,
        });

        // 📈 Alta nueva: la cuenta se creó hace menos de 10 minutos
        const createdAt = new Date(session.user.created_at || 0).getTime();
        if (createdAt && Date.now() - createdAt < 10 * 60 * 1000) {
          track('signup');
        }

        await loadUserHistorySafe(session.user.id);
        
        // 🔒 Sincronizar uso diario con el servidor
        await AccessService.syncServerUsage();

        checkTrialStatus(session.user);
        updateTrialBannerUI();
        
        // 🔑 Actualiza el header
        updateHomeAuthUI();
      }
    } else {
      // LOGOUT
      lastUserId = null; // Reseteamos la memoria
      mutations.setUser(null);
      mutations.setUserPremium(false);
      mutations.setUserAdmin(false);
      mutations.setTrialActive(false);
      updateHomeAuthUI();
    }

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

  // Inicializar mejoras de UX
  addShakeAnimation();
  initButtonEnhancer();

  // 🔌 Inicializar PWA (Service Worker, install prompt, offline detection)
  PWAService.init();

  // 🎨 Inicializar sistema de temas (dark mode)
  ThemeService.init();

  // 🔄 Scroll Listener para botón "Volver arriba"
  const backToTop = document.getElementById('back-to-top');
  if (backToTop) {
    window.addEventListener('scroll', () => {
      if (window.scrollY > 300) backToTop.classList.add('show');
      else backToTop.classList.remove('show');
    });
  }

  clearTimeout(loaderFailsafe);
  hideLoader();
  showHomeScreen();
  handleShortcutAction();
  renderCountdown();
  renderStudyPlan();
  showWeeklyReportIfNeeded();

  // Precarga de preguntas en background para modo offline
  setTimeout(() => {
    if (navigator.onLine) {
      const license = state.app.activeLicense || 'PER';
      QuestionService.getRandom(50, 'all', license).catch(() => {});
    }
  }, 5000);

  // 🆕 BIENVENIDA AUTOMÁTICA
  if (!localStorage.getItem('welcome_seen_v1')) {
    openWelcomeModal();
    localStorage.setItem('welcome_seen_v1', 'true');
  }

  // 📅 Refrescar banner diario tras completar cualquier examen
  document.addEventListener('history-updated', () => {
    updateDailyGoalBanner();
    AchievementsService.checkAndUnlock();
  });

  // 🎯 Event listener para cambio de licencia
  document.addEventListener('license-changed', async () => {
    logger.log('License changed, updating UI...');

    renderLicenseSelector();
    refreshHomeForActiveLicense({ resetFilters: true });
    AccessService.loadDailyUsage();

    if (state.user.data?.id) {
      await loadUserHistorySafe(state.user.data.id);
      await AccessService.syncServerUsage();
      initHomeScreen();
    }
  });

}

// ---------------------------------
// DOM READY (UNA SOLA VEZ)
// ---------------------------------
document.addEventListener('DOMContentLoaded', initApp);

// PWA SW registration moved to index.html
