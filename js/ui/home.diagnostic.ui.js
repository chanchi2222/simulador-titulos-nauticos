/**
 * js/ui/home.diagnostic.ui.js
 * Diagnóstico inteligente, contador de graduados y banner de objetivo diario.
 */

import { state } from '../state.js';
import { DiagnosticService } from '../services/diagnostic.service.js';
import { AccessService } from '../services/access.service.js';
import { getSupabase } from '../services/supabaseClient.js';
import { openPredictionModal } from './modals.ui.js';
import { showToast } from './toast.ui.js';
import { logger } from '../utils/logger.js';
import { getLicenseConfig } from '../config.js';

export function updateDiagnosticUI() {
  const textEl = document.getElementById('home-diagnostic-text');
  const actionTextEl = document.getElementById('home-diagnostic-action-text');
  const actionButton = document.getElementById('home-diagnostic-button');

  if (!textEl || !actionTextEl || !actionButton) return;

  const diagnosis = DiagnosticService.analyze();
  textEl.textContent = diagnosis.message;

  if (diagnosis.ready && diagnosis.recommendedAction) {
    actionTextEl.innerHTML = diagnosis.actionMessage;
    actionButton.classList.remove('hidden');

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

export function updateGraduateCount() {
  const el = document.getElementById('graduates-count');
  const modalEl = document.getElementById('graduate-modal-count');

  let total = 1240;

  if (el) el.textContent = total;
  if (modalEl) modalEl.textContent = total;

  const supabase = getSupabase();
  if (!supabase) return;

  const activeLicense = state.app.activeLicense || 'PER';
  const passMark = getLicenseConfig(activeLicense).passingScore;

  // Contamos en exam_results (tabla que escribe la app) y, por compatibilidad,
  // en exam_history; nos quedamos con el mayor para no duplicar si una es vista
  // de la otra.
  const primary = supabase
    .from('exam_results')
    .select('*', { count: 'exact', head: true })
    .eq('license_type', activeLicense)
    .gte('score', passMark);

  const legacy = supabase
    .from('exam_history')
    .select('*', { count: 'exact', head: true })
    .eq('license_type', activeLicense)
    .gte('general_correct', passMark);

  Promise.all([primary, legacy]).then(([primaryRes, legacyRes]) => {
    if (primaryRes.error && legacyRes.error) {
      logger.warn('⚠️ No se pudo obtener el contador de graduados:', primaryRes.error.message);
      return;
    }

    const count = Math.max(primaryRes.count || 0, legacyRes.count || 0);
    total += count;

    if (el) el.textContent = total;
    if (modalEl) modalEl.textContent = total;
    logger.log('🎓 Graduados contados:', total);
  });
}

export function updateDailyGoalBanner() {
  const banner = document.getElementById('daily-goal-banner');
  const msgEl = document.getElementById('daily-goal-msg');
  const iconEl = document.getElementById('daily-goal-icon');
  if (!banner || !msgEl) return;

  const history = state.history.examHistoryCache || [];
  const today = new Date().toDateString();

  const practicedToday = history.some(h => {
    if (!h.created_at) return false;
    return new Date(h.created_at).toDateString() === today;
  });

  if (practicedToday) {
    banner.className = banner.className.replace(/bg-\S+/g, '').trim();
    banner.classList.add('bg-emerald-50', 'border-emerald-200');
    if (iconEl) iconEl.textContent = '✅';
    msgEl.textContent = '¡Ya practicaste hoy! Sigue así ⚓';
    msgEl.className = 'text-sm font-semibold text-emerald-700';
  } else {
    banner.className = banner.className.replace(/bg-\S+/g, '').trim();
    banner.classList.add('bg-amber-50', 'border-amber-200');
    if (iconEl) iconEl.textContent = '⚠️';
    msgEl.textContent = 'Aún no has practicado hoy. ¡Tu racha te necesita!';
    msgEl.className = 'text-sm font-semibold text-amber-700';
  }

  banner.classList.remove('hidden');
}

export function handleApprovalPrediction() {
  AccessService.executeProtectedAction('approval_prediction', () => {
    const result = DiagnosticService.calculateApprovalProbability();

    if (!result.ready) {
      showToast(result.msg, 'info');
      return false;
    }

    openPredictionModal(result);
  });
}
