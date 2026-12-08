/**
 * js/services/notifications.service.js
 * Notificaciones del navegador para recordar la racha.
 */

import { state } from '../state.js';
import { logger } from '../utils/logger.js';

const STORAGE_KEY = 'per_notification_scheduled';
const CHECK_HOUR = 18; // 6 PM

export const NotificationService = {
  async requestPermission() {
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    const result = await Notification.requestPermission();
    return result === 'granted';
  },

  scheduleStreakReminder() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const now = new Date();
    const todayKey = now.toISOString().split('T')[0];

    // Solo programar una vez al día
    if (localStorage.getItem(STORAGE_KEY) === todayKey) return;

    const history = state.history.examHistoryCache || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const practicedToday = history.some(h => {
      const d = new Date(h.created_at);
      d.setHours(0, 0, 0, 0);
      return d.getTime() === today.getTime();
    });

    // Si ya practicó hoy, no notificar
    if (practicedToday) return;

    const streak = state.user.streak?.count || 0;
    if (streak < 2) return;

    // Calcular ms hasta las 18:00
    const target = new Date();
    target.setHours(CHECK_HOUR, 0, 0, 0);
    const delay = target.getTime() - now.getTime();

    if (delay <= 0) {
      // Ya pasaron las 18:00, enviar ahora si no ha practicado
      this._sendNotification(streak);
    } else {
      setTimeout(() => {
        // Re-check: quizás practicó entre que se programó y ahora
        const freshHistory = state.history.examHistoryCache || [];
        const stillNotPracticed = !freshHistory.some(h => {
          const d = new Date(h.created_at);
          d.setHours(0, 0, 0, 0);
          return d.getTime() === today.getTime();
        });
        if (stillNotPracticed) this._sendNotification(streak);
      }, delay);
    }

    localStorage.setItem(STORAGE_KEY, todayKey);
  },

  _sendNotification(streak) {
    try {
      new Notification('Náutica Recreo España', {
        body: `Tu racha de ${streak} días peligra. ¡Practica hoy para no perderla!`,
        icon: '/icons/icon-192.png',
        tag: 'streak-reminder'
      });
    } catch (e) {
      logger.warn('[Notifications] Error:', e);
    }
  }
};
