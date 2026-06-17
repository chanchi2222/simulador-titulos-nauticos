/**
 * js/services/achievements.service.js
 * Sistema de logros desbloqueables.
 */

import { state } from '../state.js';
import { showToast } from '../ui/toast.ui.js';

const STORAGE_KEY = 'per_achievements_unlocked';

const ACHIEVEMENTS = [
  { id: 'first_exam', icon: '🎯', title: 'Primera Navegación', desc: 'Completa tu primer examen', check: (h) => h.length >= 1 },
  { id: 'five_exams', icon: '📚', title: 'Estudiante Aplicado', desc: 'Completa 5 exámenes', check: (h) => h.length >= 5 },
  { id: 'ten_exams', icon: '🏅', title: 'Marinero Curtido', desc: 'Completa 10 exámenes', check: (h) => h.length >= 10 },
  { id: 'twenty_exams', icon: '⚓', title: 'Lobo de Mar', desc: 'Completa 20 exámenes', check: (h) => h.length >= 20 },
  { id: 'first_pass', icon: '✅', title: 'Primer Aprobado', desc: 'Aprueba un examen por primera vez', check: (h) => h.some(e => e.is_apto || (e.score >= 32)) },
  { id: 'perfect_score', icon: '💯', title: 'Perfección', desc: 'Consigue un 45/45 o nota máxima', check: (h) => h.some(e => e.score === e.total_questions && e.total_questions > 0) },
  { id: 'streak_3', icon: '🔥', title: 'En Racha', desc: 'Mantén una racha de 3 días', check: () => (state.user.streak?.count || 0) >= 3 },
  { id: 'streak_7', icon: '🔥🔥', title: 'Semana Perfecta', desc: '7 días consecutivos practicando', check: () => (state.user.streak?.count || 0) >= 7 },
  { id: 'streak_30', icon: '👑', title: 'Disciplina de Capitán', desc: '30 días de racha', check: () => (state.user.streak?.count || 0) >= 30 },
  { id: 'survival_10', icon: '💀', title: 'Superviviente', desc: 'Consigue 10 puntos en supervivencia', check: () => false },
  { id: 'no_failures_ripa', icon: '🚢', title: 'Maestro RIPA', desc: 'Aprueba un examen sin fallar en RIPA', check: (h) => h.some(e => e.topic_stats?.['Reglamento (RIPA)']?.correct === e.topic_stats?.['Reglamento (RIPA)']?.total && e.topic_stats?.['Reglamento (RIPA)']?.total > 0) },
];

function getUnlocked() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

function saveUnlocked(ids) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
}

export const AchievementsService = {
  ACHIEVEMENTS,

  checkAndUnlock() {
    const history = state.history.examHistoryCache || [];
    const unlocked = getUnlocked();
    const newlyUnlocked = [];

    ACHIEVEMENTS.forEach(a => {
      if (unlocked.includes(a.id)) return;
      try {
        if (a.check(history)) {
          unlocked.push(a.id);
          newlyUnlocked.push(a);
        }
      } catch {}
    });

    if (newlyUnlocked.length > 0) {
      saveUnlocked(unlocked);
      newlyUnlocked.forEach(a => {
        showToast(`${a.icon} Logro desbloqueado: ${a.title}`, 'success', 5000);
      });
    }

    return unlocked;
  },

  getAll() {
    const unlocked = getUnlocked();
    return ACHIEVEMENTS.map(a => ({
      ...a,
      unlocked: unlocked.includes(a.id)
    }));
  },

  getUnlockedCount() {
    return getUnlocked().length;
  },

  getTotal() {
    return ACHIEVEMENTS.length;
  }
};
