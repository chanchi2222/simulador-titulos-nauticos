/**
 * js/services/syllabus.service.js
 * Servicio para el temario teórico por titulación.
 */

import { getSupabase } from './supabaseClient.js';
import { state } from '../state.js';
import { logger } from '../utils/logger.js';

// Caché en memoria (el temario cambia poco)
let _cache = null;

export const SyllabusService = {

  /**
   * Obtiene las unidades de una titulación.
   * @param {string} licenseType - PNB | PER | PY | CY
   * @returns {Promise<Array<{unit_number:number,title:string,pdf_url:string}>>}
   */
  async getUnits(licenseType) {
    const sb = getSupabase();
    if (!sb) return [];

    const license = licenseType || state.app.activeLicense || 'PER';

    // Usar caché si existe
    if (_cache && _cache[license]) return _cache[license];

    try {
      const { data, error } = await sb
        .from('syllabus_units')
        .select('unit_number, title, pdf_url')
        .eq('license_type', license)
        .order('unit_number', { ascending: true });

      if (error) {
        logger.warn('Error cargando temario:', error.message);
        return [];
      }

      if (!_cache) _cache = {};
      _cache[license] = data || [];
      return _cache[license];

    } catch (e) {
      logger.warn('Error cargando temario:', e);
      return [];
    }
  },

  /**
   * Invalida la caché (para repintar tras cambios).
   */
  clearCache() {
    _cache = null;
  }
};
