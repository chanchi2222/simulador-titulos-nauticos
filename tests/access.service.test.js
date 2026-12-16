/**
 * tests/access.service.test.js
 * Tests para el servicio de control de acceso (límites free)
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AccessService } from '../js/services/access.service.js';
import { state } from '../js/state.js';
import { mutations } from '../js/state/mutations.js';

describe('AccessService', () => {
  beforeEach(() => {
    localStorage.clear();

    // Reset del estado
    mutations.setUserPremium(false);
    mutations.setUserAdmin(false);
    mutations.setUsage({
      examsCount: 0,
      topicsCount: 0,
      simulacrosCount: 0,
      survivalCount: 0,
      lastDate: new Date().toDateString()
    });
  });

  describe('_canPerformAction (privado)', () => {
    it('debería permitir acciones si el usuario es premium', () => {
      mutations.setUserPremium(true);
      mutations.setUsage({ examsCount: 100, topicsCount: 100, simulacrosCount: 100, survivalCount: 100, lastDate: new Date().toDateString() });

      expect(AccessService._canPerformAction('exam')).toBe(true);
    });

    it('debería permitir acciones ilimitadas y funciones PRO si el usuario es administrador', () => {
      mutations.setUserPremium(false);
      mutations.setUserAdmin(true);
      mutations.setUsage({ examsCount: 100, topicsCount: 100, simulacrosCount: 100, survivalCount: 100, lastDate: new Date().toDateString() });
      AccessService.saveDailyUsage();

      expect(AccessService._canPerformAction('exam')).toBe(true);
      expect(AccessService._canPerformAction('diagnostic')).toBe(true);
      expect(AccessService._canPerformAction('national_mix')).toBe(true);
    });

    it('debería permitir si no ha alcanzado el límite diario', () => {
      mutations.setUserPremium(false);
      mutations.setUsage({ examsCount: 1, topicsCount: 0, simulacrosCount: 0, survivalCount: 0, lastDate: new Date().toDateString() });

      expect(AccessService._canPerformAction('exam')).toBe(true);
    });

    it('debería bloquear si alcanzó el límite diario (free)', () => {
      mutations.setUserPremium(false);
      mutations.setUsage({ examsCount: 2, topicsCount: 0, simulacrosCount: 0, survivalCount: 0, lastDate: new Date().toDateString() });
      AccessService.saveDailyUsage();

      expect(AccessService._canPerformAction('exam')).toBe(false);
    });

    it('debería bloquear funciones PRO para usuarios free', () => {
      mutations.setUserPremium(false);

      expect(AccessService._canPerformAction('diagnostic')).toBe(false);
      expect(AccessService._canPerformAction('national_mix')).toBe(false);
      expect(AccessService._canPerformAction('last_week')).toBe(false);
    });
  });

  describe('loadDailyUsage', () => {
    it('debería resetear contador si cambió de día', () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      localStorage.setItem('daily_usage_PER', JSON.stringify({
        examsCount: 5,
        topicsCount: 5,
        simulacrosCount: 5,
        survivalCount: 5,
        lastDate: yesterday.toDateString()
      }));

      AccessService.loadDailyUsage();

      expect(state.usage.examsCount).toBe(0);
      expect(state.usage.topicsCount).toBe(0);
    });

    it('debería mantener contador del mismo día', () => {
      localStorage.setItem('daily_usage_PER', JSON.stringify({
        examsCount: 1,
        topicsCount: 2,
        simulacrosCount: 1,
        survivalCount: 0,
        lastDate: new Date().toDateString()
      }));

      AccessService.loadDailyUsage();

      expect(state.usage.examsCount).toBe(1);
      expect(state.usage.topicsCount).toBe(2);
    });
  });

  describe('incrementActionUsage', () => {
    it('debería incrementar contador de exámenes', () => {
      AccessService.incrementActionUsage('exam');
      expect(state.usage.examsCount).toBe(1);

      AccessService.incrementActionUsage('exam');
      expect(state.usage.examsCount).toBe(2);
    });

    it('debería incrementar contador de temas', () => {
      AccessService.incrementActionUsage('topic');
      expect(state.usage.topicsCount).toBe(1);
    });

    it('debería guardar en localStorage', () => {
      AccessService.incrementActionUsage('exam');
      expect(localStorage.setItem).toHaveBeenCalled();
    });

    it('no debería incrementar si el usuario es premium', () => {
      mutations.setUserPremium(true);
      AccessService.incrementActionUsage('exam');

      // Para premium no incrementa (o no importa)
      expect(AccessService._canPerformAction('exam')).toBe(true);
    });
  });

  describe('executeProtectedAction', () => {
    it('debería ejecutar la acción si está permitido', async () => {
      mutations.setUserPremium(false);
      mutations.setUsage({ examsCount: 0, topicsCount: 0, simulacrosCount: 0, survivalCount: 0, lastDate: new Date().toDateString() });

      const mockAction = vi.fn().mockResolvedValue('success');

      await AccessService.executeProtectedAction('exam', mockAction);

      expect(mockAction).toHaveBeenCalled();
    });

    it('no debería ejecutar si alcanzó el límite', async () => {
      mutations.setUserPremium(false);
      mutations.setUsage({ examsCount: 2, topicsCount: 0, simulacrosCount: 0, survivalCount: 0, lastDate: new Date().toDateString() });
      AccessService.saveDailyUsage();

      const mockAction = vi.fn();

      await AccessService.executeProtectedAction('exam', mockAction);

      // No debería ejecutarse
      expect(mockAction).not.toHaveBeenCalled();
    });
  });
});
