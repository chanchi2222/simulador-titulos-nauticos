/**
 * js/utils/analytics.js
 * Eventos de producto. Si gtag no está (bloqueador, offline, local), no pasa nada.
 */

const DEBUG = false;

function gtagAvailable() {
  return typeof window !== 'undefined' && typeof window.gtag === 'function';
}

/**
 * Envía un evento a GA4. Nunca lanza: la analítica no puede romper la app.
 * @param {string} name  nombre del evento (snake_case)
 * @param {object} params
 */
export function track(name, params = {}) {
  if (!name) return;
  try {
    if (gtagAvailable()) {
      window.gtag('event', name, params);
    }
    if (DEBUG) console.debug('[analytics]', name, params);
  } catch (_) {
    /* silencio: nunca romper por analítica */
  }
}

/** Marca la visita del día. Devuelve true si es la primera de hoy. */
export function trackDailyReturn() {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const last = localStorage.getItem('last_seen_day');
    if (last === today) return false;
    localStorage.setItem('last_seen_day', today);
    // Racha de días seguidos, para saber si vuelven.
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const streak = last === yesterday ? Number(localStorage.getItem('day_streak') || 1) + 1 : 1;
    localStorage.setItem('day_streak', String(streak));
    track('daily_return', { streak, is_first_visit: last === null });
    return true;
  } catch (_) {
    return false;
  }
}
