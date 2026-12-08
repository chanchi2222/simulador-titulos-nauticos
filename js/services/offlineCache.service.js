import { logger } from '../utils/logger.js';
/**
 * js/services/offlineCache.service.js
 * Cache de preguntas en IndexedDB para modo offline.
 */

const DB_NAME = 'per-offline-cache';
const DB_VERSION = 1;
const STORE_NAME = 'questions';

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export const OfflineCacheService = {
  async cacheQuestions(questions) {
    if (!questions || questions.length === 0) return;
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      questions.forEach(q => { if (q.id) store.put(q); });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
      db.close();
    } catch (e) {
      logger.warn('[OfflineCache] Error caching:', e);
    }
  },

  async getRandomOffline(limit = 20, licenseType = 'PER') {
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const all = await new Promise((resolve, reject) => {
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
      });
      db.close();

      const filtered = all.filter(q => (q.license_type || 'PER') === licenseType);
      // Fisher-Yates shuffle
      for (let i = filtered.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [filtered[i], filtered[j]] = [filtered[j], filtered[i]];
      }
      return filtered.slice(0, limit);
    } catch (e) {
      logger.warn('[OfflineCache] Error reading:', e);
      return [];
    }
  },

  async getCachedCount() {
    try {
      const db = await openDB();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const count = await new Promise((resolve, reject) => {
        const req = store.count();
        req.onsuccess = () => resolve(req.result);
        req.onerror = reject;
      });
      db.close();
      return count;
    } catch { return 0; }
  }
};
