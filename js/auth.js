/**
 * js/auth.js
 * Módulo encargado de las acciones de Login, Registro y Logout.
 */
import { supabaseClient } from './services/supabaseClient.js';
import { state } from './state.js';
import { showToast } from './ui/toast.ui.js';
import { closeAuthModal } from './ui/modals.ui.js';

/**
 * Función que actualiza los textos del modal (Login vs Registro)
 */
export function updateAuthModalUI() {
    const mode = state.ui.authMode;
    const title = document.getElementById('auth-modal-title');
    const submitBtn = document.getElementById('auth-submit-btn');
    const toggleBtn = document.getElementById('auth-toggle-btn');

    if (title) title.textContent = mode === 'login' ? 'Bienvenido a bordo' : 'Crea tu cuenta';
    if (submitBtn) submitBtn.textContent = mode === 'login' ? 'Entrar' : 'Registrarse';
    if (toggleBtn) {
        toggleBtn.textContent = mode === 'login' 
            ? '¿No tienes cuenta? Regístrate' 
            : '¿Ya tienes cuenta? Inicia sesión';
    }
}

/**
 * Gestiona el Login y Registro
 */
async function handleAuth(event) {
    if (event) event.preventDefault();
    
    if (!supabaseClient) {
        showToast("Error: No hay conexión con la base de datos", "error");
        return;
    }

    const email = document.getElementById('auth-email')?.value.trim();
    const password = document.getElementById('auth-password')?.value;

    if (!email || !password) {
        showToast("Por favor, rellena email y contraseña", "warning");
        return;
    }

    // Feedback visual en el botón
    const submitBtn = document.getElementById('auth-submit-btn');
    const originalText = submitBtn ? submitBtn.textContent : 'Entrar';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Procesando...";
    }

    try {
        let result;
        if (state.ui.authMode === 'login') {
            result = await supabaseClient.auth.signInWithPassword({ email, password });
        } else {
            result = await supabaseClient.auth.signUp({ email, password });
        }

        if (result.error) throw result.error;

        if (state.ui.authMode === 'signup') {
            showToast("Registro correcto. ¡Bienvenido!", "success");
        } else {
            showToast("Sesión iniciada correctamente", "success");
            closeAuthModal();
            // La actualización del Home la hace main.js automáticamente al detectar el evento
        }
    } catch (e) {
        console.error("Error Auth:", e.message);
        showToast("Error: Credenciales incorrectas o fallo de red", "error");
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = originalText;
        }
    }
}

/**
 * Cierra la sesión
 */
async function handleLogout() {
    if (!supabaseClient) return;
    try {
        await supabaseClient.auth.signOut();
        showToast("Sesión cerrada", "info");
        // main.js detectará el evento y limpiará la pantalla
    } catch (e) {
        showToast("Error al cerrar sesión", "error");
    }
}

// ==========================================
// EXPOSICIÓN GLOBAL (ESTO ARREGLA EL ERROR)
// ==========================================
// Hacemos que las funciones sean visibles para el HTML (onclick)
window.handleAuth = handleAuth;
window.handleLogout = handleLogout;
window.updateAuthModalUI = updateAuthModalUI;