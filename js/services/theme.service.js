/**
 * js/services/theme.service.js
 * Gestión de tema claro/oscuro con persistencia y detección de preferencias del sistema
 */

import { logger } from '../utils/logger.js';

export class ThemeService {
  static THEME_KEY = 'preferred_theme';
  static currentTheme = 'light'; // 'light' | 'dark' | 'auto'

  /**
   * Inicializa el sistema de temas
   */
  static init() {
    // 1️⃣ Cargar preferencia guardada (o auto)
    const savedTheme = localStorage.getItem(ThemeService.THEME_KEY) || 'auto';
    ThemeService.setTheme(savedTheme, false);

    // 2️⃣ Escuchar cambios en preferencias del sistema
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      if (ThemeService.currentTheme === 'auto') {
        ThemeService.applyTheme(e.matches ? 'dark' : 'light');
      }
    });

    // 3️⃣ Renderizar el toggle de tema en el DOM
    ThemeService.renderThemeToggle();

    logger.log('[Theme] Initialized with theme:', savedTheme);
  }

  /**
   * Establece el tema (light, dark, auto)
   * @param {string} theme - 'light' | 'dark' | 'auto'
   * @param {boolean} persist - Si se debe guardar en localStorage
   */
  static setTheme(theme, persist = true) {
    ThemeService.currentTheme = theme;

    if (persist) {
      localStorage.setItem(ThemeService.THEME_KEY, theme);
    }

    // Determinar qué tema aplicar realmente
    let effectiveTheme = theme;

    if (theme === 'auto') {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      effectiveTheme = prefersDark ? 'dark' : 'light';
    }

    ThemeService.applyTheme(effectiveTheme);
    ThemeService.updateToggleUI();

    // Disparar evento para que otros componentes reaccionen
    window.dispatchEvent(new CustomEvent('theme-changed', {
      detail: { theme: effectiveTheme, preference: theme }
    }));
  }

  /**
   * Aplica el tema al DOM
   */
  static applyTheme(theme) {
    const root = document.documentElement;

    if (theme === 'dark') {
      root.classList.add('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#0f172a');
    } else {
      root.classList.remove('dark');
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#3b82f6');
    }

    // 🔧 FIX: Forzar reflow para que Tailwind aplique los estilos
    void root.offsetHeight;

    logger.log('[Theme] Applied:', theme);
  }

  /**
   * Alterna entre light/dark/auto
   */
  static toggle() {
    const themes = ['light', 'dark', 'auto'];
    const currentIndex = themes.indexOf(ThemeService.currentTheme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];

    ThemeService.setTheme(nextTheme);
  }

  /**
   * Renderiza el toggle de tema en el header
   */
  static renderThemeToggle() {
    const authSection = document.getElementById('logged-ui');
    if (!authSection) {
      // Si el usuario no está logueado, poner el toggle al lado del botón de login
      const authBtn = document.getElementById('auth-section');
      if (authBtn) {
        const toggle = ThemeService.createToggleButton();
        authBtn.insertBefore(toggle, authBtn.firstChild);
      }
      return;
    }

    // Si está logueado, agregarlo dentro del user menu
    const toggle = ThemeService.createToggleButton();
    authSection.insertBefore(toggle, authSection.firstChild);
  }

  /**
   * Crea el botón de toggle
   */
  static createToggleButton() {
    const button = document.createElement('button');
    button.id = 'theme-toggle-btn';
    button.className = 'p-2 text-slate-400 hover:text-slate-600 dark:text-slate-300 dark:hover:text-white transition rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700';
    button.title = 'Cambiar tema';
    button.setAttribute('aria-label', 'Cambiar tema de color');

    button.addEventListener('click', () => ThemeService.toggle());

    ThemeService.updateToggleIcon(button);

    return button;
  }

  /**
   * Actualiza el icono del toggle según el tema actual
   */
  static updateToggleUI() {
    const button = document.getElementById('theme-toggle-btn');
    if (button) {
      ThemeService.updateToggleIcon(button);
    }
  }

  /**
   * Actualiza el icono interno del botón
   */
  static updateToggleIcon(button) {
    const icons = {
      light: '☀️',
      dark: '🌙',
      auto: '🌗'
    };

    const labels = {
      light: 'Modo claro',
      dark: 'Modo oscuro',
      auto: 'Automático'
    };

    button.innerHTML = icons[ThemeService.currentTheme];
    button.title = labels[ThemeService.currentTheme];
  }

  /**
   * Obtiene el tema efectivo actual (sin contar 'auto')
   */
  static getEffectiveTheme() {
    if (ThemeService.currentTheme === 'auto') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return ThemeService.currentTheme;
  }

  /**
   * Verifica si el modo oscuro está activo
   */
  static isDark() {
    return document.documentElement.classList.contains('dark');
  }
}
