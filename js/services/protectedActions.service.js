/**
 * js/services/protectedActions.service.js
 * Control de acciones PRO / FREE
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { showToast } from '../ui/toast.ui.js';
import {
  showPremiumModal
} from '../ui/modals.ui.js';

const DAILY_LIMITS = {
  exam: 2,
  topic: 5,
};

export function canPerformAction(type) {
  // PRO o administrador → sin límites
  if (state.user.isAdmin || state.user.isPremium) return true;

  const usage = state.usage || { examsCount: 0, topicsCount: 0 };

  if (type === 'exam' && usage.examsCount >= DAILY_LIMITS.exam) {
    showToast(`Límite diario alcanzado (${DAILY_LIMITS.exam} exámenes).`, 'warning');
    showPremiumModal();
    return false;
  }

  if (type === 'topic') {
  if (state.user.isPremium) return true;

  if (usage.topicsCount >= DAILY_LIMITS.topic) {
    showToast(
      `Límite diario alcanzado (${DAILY_LIMITS.topic} temas).`,
      'warning'
    );
    showPremiumModal();
    return false;
  }

  return true;
}

  if (type === 'survival') {
    showToast('Modo Supervivencia solo para usuarios PRO', 'info');
    showPremiumModal();
    return false;
  }

  return true;
}

export function incrementUsage(type) {
  if (state.user.isAdmin || state.user.isPremium) return;

  if (type === 'exam') {
    mutations.setUsage({
      ...state.usage,
      examsCount: (state.usage.examsCount || 0) + 1,
    });
  }

  if (type === 'topic') {
    mutations.setUsage({
      ...state.usage,
      topicsCount: (state.usage.topicsCount || 0) + 1,
    });
  }
}

