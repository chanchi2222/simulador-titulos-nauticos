/**
 * js/services/notes.service.js
 * Notas personales asociadas a preguntas (localStorage).
 */

const STORAGE_KEY = 'per_question_notes';

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch { return {}; }
}

function saveAll(notes) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
}

export const NotesService = {
  get(questionId) {
    return loadAll()[questionId] || '';
  },

  set(questionId, text) {
    const all = loadAll();
    if (text.trim()) {
      all[questionId] = text.trim();
    } else {
      delete all[questionId];
    }
    saveAll(all);
  },

  has(questionId) {
    return !!loadAll()[questionId];
  },

  getAll() {
    return loadAll();
  }
};
