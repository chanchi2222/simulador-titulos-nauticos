/**
 * tests/theme.service.test.js
 * Tests para el servicio de temas (dark mode)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ThemeService } from '../js/services/theme.service.js';

describe('ThemeService', () => {
  beforeEach(() => {
    // Reset del estado
    ThemeService.currentTheme = 'light';
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  describe('setTheme', () => {
    it('debería establecer tema light correctamente', () => {
      ThemeService.setTheme('light');

      expect(ThemeService.currentTheme).toBe('light');
      expect(document.documentElement.classList.contains('dark')).toBe(false);
      expect(localStorage.setItem).toHaveBeenCalledWith('preferred_theme', 'light');
    });

    it('debería establecer tema dark correctamente', () => {
      ThemeService.setTheme('dark');

      expect(ThemeService.currentTheme).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(localStorage.setItem).toHaveBeenCalledWith('preferred_theme', 'dark');
    });

    it('debería respetar preferencia del sistema en modo auto', () => {
      // Simular que el sistema prefiere dark mode
      window.matchMedia = vi.fn().mockImplementation(query => ({
        matches: query === '(prefers-color-scheme: dark)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      ThemeService.setTheme('auto');

      expect(ThemeService.currentTheme).toBe('auto');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('no debería persistir si persist = false', () => {
      ThemeService.setTheme('dark', false);

      expect(localStorage.setItem).not.toHaveBeenCalled();
    });
  });

  describe('toggle', () => {
    it('debería alternar entre light -> dark -> auto -> light', () => {
      ThemeService.setTheme('light', false);
      ThemeService.toggle();
      expect(ThemeService.currentTheme).toBe('dark');

      ThemeService.toggle();
      expect(ThemeService.currentTheme).toBe('auto');

      ThemeService.toggle();
      expect(ThemeService.currentTheme).toBe('light');
    });
  });

  describe('getEffectiveTheme', () => {
    it('debería retornar el tema actual si no es auto', () => {
      ThemeService.setTheme('dark', false);
      expect(ThemeService.getEffectiveTheme()).toBe('dark');
    });

    it('debería resolver auto basado en preferencia del sistema', () => {
      window.matchMedia = vi.fn().mockImplementation(query => ({
        matches: query === '(prefers-color-scheme: dark)',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }));

      ThemeService.setTheme('auto', false);
      expect(ThemeService.getEffectiveTheme()).toBe('dark');
    });
  });

  describe('isDark', () => {
    it('debería retornar true cuando dark mode está activo', () => {
      ThemeService.setTheme('dark', false);
      expect(ThemeService.isDark()).toBe(true);
    });

    it('debería retornar false cuando light mode está activo', () => {
      ThemeService.setTheme('light', false);
      expect(ThemeService.isDark()).toBe(false);
    });
  });
});
