/**
 * js/utils/logger.js
 * Logger condicional: activo solo en desarrollo.
 * En producción, log/info no imprimen nada.
 * warn y error siempre se muestran (son errores reales).
 */

const isDev = typeof import.meta !== 'undefined' && import.meta.env?.DEV === true;

export const logger = {
  /** Solo imprime en dev */
  log(...args) {
    if (isDev) console.log(...args);
  },

  /** Solo imprime en dev */
  info(...args) {
    if (isDev) console.info(...args);
  },

  /** Siempre imprime (advertencia real) */
  warn(...args) {
    console.warn(...args);
  },

  /** Siempre imprime (error real) */
  error(...args) {
    console.error(...args);
  },
};
