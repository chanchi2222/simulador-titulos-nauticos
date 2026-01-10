import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { getSupabase } from '../services/supabaseClient.js';
import { showToast } from './toast.ui.js';

const supabase = getSupabase();

export function openSettings() {
  if (!state.user.data) {
    showToast('Debes iniciar sesión', 'warning');
    return;
  }

  const modal = document.getElementById('settings-modal');
  modal?.classList.remove('hidden');

  // Rellenar datos
  const nickInput = document.getElementById('settings-nick');
  if (nickInput) {
    nickInput.value = state.user.data.nick || '';
  }

  const badge = document.getElementById('profile-status-badge');
  if (badge) {
    badge.textContent = state.user.isPremium ? 'Usuario PRO' : 'Usuario FREE';
  }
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
  closeSettings();
}
