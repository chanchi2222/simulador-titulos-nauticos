/**
 * js/ui/licenseSelector.ui.js
 * Selector de tipo de licencia náutica
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { LICENSE_CONFIGS } from '../config.js';
import { showToast } from './toast.ui.js';
import { logger } from '../utils/logger.js';

/**
 * Renderiza el selector de licencia en el home
 */
export function renderLicenseSelector() {
  const container = document.getElementById('license-selector-container');
  if (!container) return;

  const licenses = Object.values(LICENSE_CONFIGS);
  const activeLicense = state.app.activeLicense || 'PER';
  const activeConfig = LICENSE_CONFIGS[activeLicense] || LICENSE_CONFIGS.PER;

  const html = `
    <div class="bg-gradient-to-r from-blue-900 to-slate-900 text-white rounded-xl p-5 mb-6 shadow-xl border border-blue-800">
      <div class="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4 pb-4 border-b border-blue-800/60">
        <div>
          <div class="flex items-center gap-2">
            <span class="text-xs uppercase tracking-wider font-extrabold px-2.5 py-1 bg-blue-600 text-white rounded-full">🎯 Título Objetivo Activo</span>
            <span class="text-xs text-blue-200">Todo el contenido está enfocado en este título</span>
          </div>
          <h2 class="text-xl sm:text-2xl font-black mt-2 flex items-center gap-2">
            <span>${activeConfig.icon}</span> ${activeConfig.name}
          </h2>
          <p class="text-xs text-slate-300 mt-1">${activeConfig.description} (${activeConfig.totalQuestions} preguntas por examen · ${Math.floor(activeConfig.timeLimit / 60)} min)</p>
        </div>
      </div>

      <div>
        <label class="block text-xs font-bold uppercase tracking-wider text-blue-300 mb-2">Cambiar de Título Náutico:</label>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          ${licenses.map(license => {
            const isActive = license.id === activeLicense;
            const isDisabled = !license.enabled;

            return `
              <button
                data-action="selectLicense"
                data-license="${license.id}"
                class="
                  flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-bold transition-all duration-200
                  ${isActive 
                    ? 'bg-blue-600 text-white shadow-lg ring-2 ring-white/50 scale-[1.02]' 
                    : 'bg-slate-800/80 hover:bg-slate-800 text-slate-200 border border-slate-700'}
                  ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:border-blue-400'}
                "
                aria-disabled="${isDisabled}"
                title="${license.description}"
              >
                <span class="text-lg">${license.icon}</span>
                <span>${license.shortName}</span>
                ${isDisabled ? '<span class="text-xs">🔒</span>' : ''}
              </button>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  container.innerHTML = html;
}

/**
 * Maneja el cambio de licencia
 */
export function handleLicenseChange(licenseType) {
  const config = LICENSE_CONFIGS[licenseType];

  if (!config) {
    logger.error('Invalid license type:', licenseType);
    return;
  }

  // Mostrar toast si está deshabilitado
  if (!config.enabled) {
    showToast('Este título aún no está disponible. Próximamente.', 'info');
    return;
  }

  if (state.app.activeLicense === licenseType) return;

  mutations.setActiveLicense(licenseType);
  showToast(`🎯 Enfocado en: ${config.shortName} - ${config.name}`, 'success');
}

/**
 * Inicializa el selector (restaura preferencia guardada)
 */
export function initLicenseSelector() {
  try {
    const saved = localStorage.getItem('preferred_license');
    if (saved && LICENSE_CONFIGS[saved]?.enabled) {
      mutations.setActiveLicense(saved);
    } else {
      mutations.setActiveLicense('PER');
      localStorage.setItem('preferred_license', 'PER');
    }
  } catch (e) {
    logger.error('Error loading license preference:', e);
    mutations.setActiveLicense('PER');
  }

  renderLicenseSelector();
}
