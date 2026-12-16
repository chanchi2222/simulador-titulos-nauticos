/**
 * js/auth.js
 * Módulo encargado de las acciones de Login, Registro y Logout.
 */
import { getSupabase } from './services/supabaseClient.js';
import { state } from './state.js';
import { mutations } from './state/mutations.js';
import { showToast } from './ui/toast.ui.js';
import { closeAuthModal, openAuthModal } from './ui/modals.ui.js';
import { logger } from './utils/logger.js';

const supabase = getSupabase();

/**
 * Función que actualiza los textos del modal (Login vs Registro)
 */
export function updateAuthModalUI() {
    const mode = state.ui.authMode;
    const title = document.getElementById('auth-modal-title');
    const submitBtn = document.getElementById('auth-submit-btn');
    const toggleBtn = document.getElementById('auth-toggle-btn');
    // NUEVO: Controlar el campo Nick
    const nickContainer = document.getElementById('nick-field-container');

    if (title) title.textContent = mode === 'login' ? 'Bienvenido a bordo' : 'Crea tu cuenta';
    if (submitBtn) submitBtn.textContent = mode === 'login' ? 'Entrar' : 'Registrarse';
    
    // Mostramos el nick solo en registro
    if (nickContainer) {
        if (mode === 'signup') nickContainer.classList.remove('hidden');
        else nickContainer.classList.add('hidden');
    }

    if (toggleBtn) {
        toggleBtn.textContent = mode === 'login' 
            ? '¿No tienes cuenta? Regístrate' 
            : '¿Ya tienes cuenta? Inicia sesión';
    }
}

/**
 * Gestiona el Login y Registro
 */
export async function handleAuth(event) {
    if (event) event.preventDefault();
    
    if (!supabase) {
        showToast("Error: No hay conexión con la base de datos", "error");
        return;
    }

    const email = document.getElementById('auth-email')?.value.trim();
    const password = document.getElementById('auth-password')?.value;
    const nick = document.getElementById('auth-nick')?.value.trim();

    if (!email || !password) {
        showToast("Por favor, rellena email y contraseña", "warning");
        return;
    }

    if (state.ui.authMode === 'signup') {
        if (!nick || nick.length < 3 || nick.length > 20) {
            showToast("El nick debe tener entre 3 y 20 caracteres", "warning");
            return;
        }
        if (!/^[a-zA-Z0-9áéíóúñÁÉÍÓÚÑ _\-]+$/.test(nick)) {
            showToast("El nick solo puede contener letras, números, espacios y guiones", "warning");
            return;
        }
    }

    const submitBtn = document.getElementById('auth-submit-btn');
    const originalText = submitBtn ? submitBtn.textContent : 'Entrar';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Procesando...";
    }

    try {
        let result;
        if (state.ui.authMode === 'login') {
            result = await supabase.auth.signInWithPassword({ email, password });
        } else {
            result = await supabase.auth.signUp({ email, password });
        }

        if (result.error) throw result.error;

        if (state.ui.authMode === 'signup') {
            // ✅ FIX: Guardar el nick en la tabla profiles tras el registro
            const userId = result.data?.user?.id;
            if (userId && nick) {
                await supabase
                    .from('profiles')
                    .upsert({ id: userId, nick }, { onConflict: 'id' });
            }
            showToast("Registro correcto. ¡Bienvenido!", "success");
            mutations.setAuthMode('login');
        } else {
            showToast("Sesión iniciada correctamente", "success");
            closeAuthModal();
        }
    } catch (e) {
        logger.error("Error Auth:", e.message);
        showToast("Error: Credenciales incorrectas o fallo de red", "error");
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    }
}

/**
 * Inicia sesión con Google (OAuth)
 */
export async function signInWithGoogle() {
    if (!supabase) return showToast("Error de conexión", "error");
    
    const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin // Vuelve a la misma página tras el login
        }
    });

    if (error) {
        logger.error("Google Auth Error:", error);
        showToast("Error al conectar con Google", "error");
    }
}

export async function resetPassword() {
  const email = state.user?.data?.email;

  if (!email) {
    showToast("No hay usuario activo", "warning");
    return;
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin
    });

    if (error) throw error;

    showToast(
      "📩 Te hemos enviado un email para cambiar tu contraseña",
      "success",
      5000
    );
  } catch (e) {
    logger.error("Reset password error:", e);
    showToast("Error enviando el email de recuperación", "error");
  }
}


/**
 * Cierra la sesión
 */
export async function handleLogout() {
  if (!supabase) return;

  try {
    await supabase.auth.signOut();

    mutations.setUser(null);
    mutations.setUserPremium(false);
    mutations.setUserAdmin(false);

    showToast("Sesión cerrada", "info");

    // ✅ FIX: usar openAuthModal en vez de manipular classList directamente
    setTimeout(() => {
      openAuthModal('login');
    }, 300);
  } catch (e) {
    logger.error("Logout error:", e);
    showToast("Error al cerrar sesión", "error");
  }
}
