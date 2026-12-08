/**
 * js/services/errorReporting.service.js
 * Recoge errores del navegador y los guarda en public.app_errors.
 *
 * Reglas:
 *  - nunca lanza ni bloquea: si falla el envío, se ignora;
 *  - máximo 10 errores por sesión;
 *  - el mismo error (mensaje + primera línea del stack) no se envía dos veces.
 */

import { getSupabase } from './supabaseClient.js';
import { state } from '../state.js';
import { logger } from '../utils/logger.js';

const MAX_PER_SESSION = 10;
const seen = new Set();
let sent = 0;

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function fingerprint(message, stack) {
  const firstFrame = (stack || '').split('\n').find(line => line.trim().startsWith('at')) || '';
  return `${message}::${firstFrame.trim()}`;
}

function appVersion() {
  try {
    return import.meta?.env?.VITE_APP_VERSION || 'web';
  } catch (_) {
    return 'web';
  }
}

/**
 * Envía un error a Supabase. Acepta Error, string o evento.
 * @param {unknown} error
 * @param {object} context  datos extra (acción, modo de examen, ruta…)
 */
export async function reportError(error, context = {}) {
  if (sent >= MAX_PER_SESSION) return;

  const message = error instanceof Error ? error.message : String(error?.message || error || 'Error desconocido');
  const stack = error instanceof Error ? error.stack : '';

  const key = fingerprint(message, stack);
  if (seen.has(key)) return;
  seen.add(key);
  sent += 1;

  const supabase = getSupabase();
  if (!supabase) return;

  try {
    await supabase.from('app_errors').insert({
      user_id: state.user?.data?.id || null,
      message: truncate(message, 500),
      stack: truncate(stack, 4000),
      source_url: truncate(window.location.href, 500),
      user_agent: truncate(navigator.userAgent, 300),
      app_version: appVersion(),
      context
    });
  } catch (e) {
    logger.warn('[errorReporting] no se pudo enviar el error', e?.message);
  }
}

export const ErrorReporting = {
  init() {
    if (typeof window === 'undefined') return;

    window.addEventListener('error', (event) => {
      // Los errores de recursos (img/script) llegan sin error object.
      const target = event.target;
      if (target && target !== window && target.tagName) {
        reportError(`${target.tagName.toLowerCase()} no cargó: ${target.src || target.href || ''}`, {
          kind: 'resource'
        });
        return;
      }
      reportError(event.error || event.message, { kind: 'error' });
    });

    window.addEventListener('unhandledrejection', (event) => {
      const reason = event.reason;
      reportError(reason instanceof Error ? reason : String(reason), {
        kind: 'unhandledrejection',
        mode: state.exam?.mode || null
      });
    });

    logger.log('[errorReporting] activo');
  },

  report: reportError
};
