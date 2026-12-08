/**
 * js/services/pwa.service.js
 * Gestión de PWA: Service Worker updates, offline status, install prompt
 */

import { showToast } from '../ui/toast.ui.js';
import { logger } from '../utils/logger.js';

export class PWAService {
  static registration = null;
  static deferredPrompt = null;
  static isOnline = navigator.onLine;

  /**
   * Inicializa el Service Worker y listeners de PWA
   */
  static async init() {
    // 1️⃣ Registrar Service Worker (vite-plugin-pwa lo genera automáticamente)
    if ('serviceWorker' in navigator) {
      try {
        const { registerSW } = await import('virtual:pwa-register');

        const updateSW = registerSW({
          immediate: true,
          onNeedRefresh() {
            PWAService.showUpdatePrompt(updateSW);
          },
          onOfflineReady() {
            showToast('✅ La app está lista para funcionar sin conexión', 'success', 5000);
            logger.log('[PWA] Offline ready');
          },
          onRegistered(registration) {
            PWAService.registration = registration;
            logger.log('[PWA] Service Worker registered');

            // Check for updates every hour
            setInterval(() => {
              registration?.update();
            }, 60 * 60 * 1000);
          },
          onRegisterError(error) {
            logger.error('[PWA] SW registration error:', error);
          }
        });

      } catch (error) {
        logger.warn('[PWA] Service Worker not available or failed to register:', error);
      }
    }

    // 2️⃣ Capturar evento de instalación de PWA
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      PWAService.deferredPrompt = e;
      PWAService.showInstallButton();
      logger.log('[PWA] Install prompt captured');
    });

    // 3️⃣ Detectar si ya está instalado
    window.addEventListener('appinstalled', () => {
      PWAService.deferredPrompt = null;
      PWAService.hideInstallButton();
      showToast('🎉 ¡App instalada correctamente!', 'success');
      logger.log('[PWA] App installed');
    });

    // 4️⃣ Monitor de conexión (online/offline)
    PWAService.setupConnectionMonitor();
  }

  /**
   * Muestra prompt para actualizar la app
   */
  static showUpdatePrompt(updateSW) {
    // Nunca cambiamos el bundle a mitad de un examen: esperamos a que termine.
    const examContainer = document.getElementById('exam-container');
    const inExam = examContainer && !examContainer.classList.contains('hidden');
    if (inExam) {
      logger.log('[PWA] Actualización aplazada hasta terminar el examen');
      document.addEventListener('history-updated', () => PWAService.showUpdatePrompt(updateSW), { once: true });
      return;
    }

    const banner = document.createElement('div');
    banner.id = 'pwa-update-banner';
    banner.className = 'fixed top-0 left-0 w-full bg-blue-600 text-white p-3 text-center z-50 shadow-lg animate-fade-in';
    banner.innerHTML = `
      <div class="flex justify-center items-center gap-4 max-w-4xl mx-auto">
        <span class="font-bold">🚀 Nueva versión disponible</span>
        <button id="pwa-update-btn" class="bg-white text-blue-600 px-4 py-1 rounded font-bold text-sm hover:bg-blue-50 transition">
          Actualizar ahora
        </button>
        <button id="pwa-update-dismiss" class="text-blue-100 hover:text-white text-sm">
          Más tarde
        </button>
      </div>
    `;

    document.body.prepend(banner);

    // Actualizar al hacer click
    document.getElementById('pwa-update-btn')?.addEventListener('click', () => {
      updateSW(true); // Forzar actualización inmediata
      banner.remove();
      showToast('⏳ Actualizando app...', 'info');
      setTimeout(() => window.location.reload(), 1000);
    });

    // Descartar
    document.getElementById('pwa-update-dismiss')?.addEventListener('click', () => {
      banner.remove();
    });
  }

  /**
   * Muestra botón de instalación de PWA
   */
  static showInstallButton() {
    // Buscar si ya existe un botón de instalación en el DOM
    const installBtn = document.getElementById('pwa-install-btn');
    if (installBtn) {
      installBtn.classList.remove('hidden');
      return;
    }

    // Si no existe, crear uno dinámicamente en el header
    const authSection = document.getElementById('auth-section');
    if (!authSection) return;

    const btn = document.createElement('button');
    btn.id = 'pwa-install-btn';
    btn.className = 'bg-green-600 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-lg hover:bg-green-700 transition flex items-center gap-2';
    btn.innerHTML = '📱 Instalar App';

    btn.addEventListener('click', () => PWAService.promptInstall());

    authSection.prepend(btn);
  }

  /**
   * Oculta botón de instalación
   */
  static hideInstallButton() {
    const btn = document.getElementById('pwa-install-btn');
    if (btn) btn.remove();
  }

  /**
   * Lanza el prompt de instalación nativo
   */
  static async promptInstall() {
    if (!PWAService.deferredPrompt) {
      showToast('La app ya está instalada o no es compatible', 'info');
      return;
    }

    PWAService.deferredPrompt.prompt();

    const { outcome } = await PWAService.deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      logger.log('[PWA] User accepted install prompt');
    } else {
      logger.log('[PWA] User dismissed install prompt');
    }

    PWAService.deferredPrompt = null;
  }

  /**
   * Monitorea el estado de conexión (online/offline)
   */
  static setupConnectionMonitor() {
    const updateConnectionStatus = () => {
      const wasOnline = PWAService.isOnline;
      PWAService.isOnline = navigator.onLine;

      const statusEl = document.getElementById('connection-status');
      if (!statusEl) return;

      if (PWAService.isOnline) {
        statusEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-green-500"></span> Conectado';

        if (!wasOnline) {
          showToast('🌐 Conexión restaurada', 'success');
        }
      } else {
        statusEl.innerHTML = '<span class="w-2 h-2 rounded-full bg-red-500"></span> Sin conexión';
        showToast('📴 Modo offline activado', 'warning', 5000);
      }

      // Disparar evento personalizado para que otros módulos puedan reaccionar
      window.dispatchEvent(new CustomEvent('connection-change', {
        detail: { isOnline: PWAService.isOnline }
      }));
    };

    window.addEventListener('online', updateConnectionStatus);
    window.addEventListener('offline', updateConnectionStatus);

    // Estado inicial
    updateConnectionStatus();
  }

  /**
   * Verifica si la app está instalada como PWA
   */
  static isInstalled() {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      document.referrer.includes('android-app://')
    );
  }

  /**
   * Limpia caché manualmente (útil para debug o logout)
   */
  static async clearCache() {
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
      logger.log('[PWA] All caches cleared');
      showToast('🗑️ Caché eliminada correctamente', 'success');
    }
  }

  /**
   * Obtiene info de almacenamiento usado (para mostrar en settings)
   */
  static async getStorageInfo() {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const estimate = await navigator.storage.estimate();
      const usedMB = (estimate.usage / (1024 * 1024)).toFixed(2);
      const quotaMB = (estimate.quota / (1024 * 1024)).toFixed(2);
      const percentUsed = ((estimate.usage / estimate.quota) * 100).toFixed(1);

      return {
        used: usedMB,
        quota: quotaMB,
        percent: percentUsed
      };
    }
    return null;
  }
}
