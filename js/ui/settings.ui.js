import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { getSupabase } from '../services/supabaseClient.js';
import { showToast } from './toast.ui.js';
import { openWelcomeModal } from './modals.ui.js';

const supabase = getSupabase();

export function openSettings() {
  if (!state.user.data) {
    showToast('Debes iniciar sesión', 'warning');
    return;
  }

  const modal = document.getElementById('settings-modal');
  modal?.classList.remove('hidden');

  // 1. Datos Básicos
  const nick = state.user.data.nick || 'Grumete';
  const email = state.user.data.email || '';
  
  const nickInput = document.getElementById('settings-nick');
  if (nickInput) nickInput.value = nick;
  
  document.getElementById('profile-name-display').textContent = nick;
  document.getElementById('profile-email-display').textContent = email;

  // 2. Avatar (Iniciales)
  const initials = nick.substring(0, 2).toUpperCase();
  const avatarEl = document.getElementById('profile-avatar');
  if(avatarEl) {
      avatarEl.textContent = initials;
      // Color dinámico según estado
      avatarEl.className = state.user.isPremium 
        ? "w-20 h-20 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-md mb-3 border-4 border-white"
        : "w-20 h-20 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-white text-2xl font-bold shadow-md mb-3 border-4 border-white";
  }

  // 3. Badge de Estado
  const badge = document.getElementById('profile-status-badge');
  if (badge) {
    if (state.user.isPremium) {
        badge.textContent = '👑 CAPITÁN PRO';
        badge.className = 'mt-3 px-3 py-1 rounded-full text-xs font-bold border bg-yellow-100 text-yellow-700 border-yellow-200';
    } else {
        badge.textContent = '⚓ GRUMETE FREE';
        badge.className = 'mt-3 px-3 py-1 rounded-full text-xs font-bold border bg-slate-100 text-slate-600 border-slate-200';
    }
  }

  // 4. Estadísticas Rápidas
  const history = state.history.examHistoryCache || [];
  let totalScore = 0;
  let totalMax = 0;
  
  history.forEach(h => {
      const s = h.score !== undefined ? h.score : h.general_correct;
      const t = h.total_questions !== undefined ? h.total_questions : h.general_total;
      if(t > 0) { totalScore += s; totalMax += t; }
  });

  const avg = totalMax > 0 ? Math.round((totalScore / totalMax) * 10) : 0;

  document.getElementById('profile-stat-exams').textContent = history.length;
  document.getElementById('profile-stat-avg').textContent = totalMax > 0 ? `${avg}/10` : '--';
}

export function closeSettings() {
  document.getElementById('settings-modal')?.classList.add('hidden');
}

export async function updateProfile() {
  const nick = document.getElementById('settings-nick')?.value.trim();
  if (!nick) {
    showToast('El nick no puede estar vacío', 'warning');
    return;
  }

  const userId = state.user.data?.id;
  if (!userId) return;

  const { error } = await supabase
    .from('profiles')
    .update({ nick })
    .eq('id', userId);

  if (error) {
    console.error(error);
    showToast('Error guardando el perfil', 'error');
    return;
  }

  mutations.setUser({
    ...state.user.data,
    nick,
  });

  showToast('Perfil actualizado', 'success');
  openSettings(); // Recargar para ver cambios en avatar
}

export function resetWelcomeModal() {
    localStorage.removeItem('welcome_seen_v1');
    closeSettings();
    openWelcomeModal();
    localStorage.setItem('welcome_seen_v1', 'true');
}
