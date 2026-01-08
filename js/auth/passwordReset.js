import { getSupabase } from '../services/supabaseClient.js';
import { showToast } from '../ui/toast.ui.js';

const supabase = getSupabase();

export async function sendPasswordReset() {
  const email = document.getElementById('reset-email')?.value?.trim();
  if (!email) {
    showToast('Introduce tu email', 'warning');
    return;
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });

  if (error) {
    showToast('Error enviando el correo', 'error');
    return;
  }

  showToast('📩 Revisa tu correo para cambiar la contraseña', 'success');
  closeResetPassword();
}

export function openResetPassword() {
  document.getElementById('reset-password-modal')?.classList.remove('hidden');
}

export function closeResetPassword() {
  document.getElementById('reset-password-modal')?.classList.add('hidden');
}
