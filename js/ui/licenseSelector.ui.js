/**
 * js/ui/licenseSelector.ui.js
 * Selector de tipo de licencia náutica
 */

import { state } from '../state.js';
import { mutations } from '../state/mutations.js';
import { LICENSE_CONFIGS } from '../config.js';
import { showToast } from './toast.ui.js';

/**
 * Renderiza el selector de licencia en el home
 */
export function renderLicenseSelector() {
  const container = document.getElementById('license-selector-container');
  if (!container) return;

  const licenses = Object.values(LICENSE_CONFIGS);
  const activeLicense = state.app.activeLicense || 'PER';

  const html = `
    <div class="flex items-center gap-2 mb-4">
      <span class="text-sm text-gray-600">Título:</span>
      <div class="flex gap-2 flex-wrap">
        ${licenses.map(license => {
          const isActive = license.id === activeLicense;
          const isDisabled = !license.enabled;

          return `
            <button
              data-action="selectLicense"
              data-license="${license.id}"
              class="
                px-4 py-2 rounded-lg text-sm font-medium transition-all
                ${isActive ? 'bg-blue-600 text-white shadow-md' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}
                ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
              "
              aria-disabled="${isDisabled}"
              title="${license.description}"
            >
              ${license.icon} ${license.shortName}
              ${isDisabled ? ' 🔒' : ''}
            </button>
          `;
        }).join('')}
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
    console.error('Invalid license type:', licenseType);
    return;
  }

  // Mostrar toast si está deshabilitado
  if (!config.enabled) {
    showToast('Este título aún no está disponible. Próximamente.', 'info');
    return;
  }

  if (state.app.activeLicense === licenseType) return;

  mutations.setActiveLicense(licenseType);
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
    console.error('Error loading license preference:', e);
    mutations.setActiveLicense('PER');
  }

  renderLicenseSelector();
}
