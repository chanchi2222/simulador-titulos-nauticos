/**
 * js/ui/navigation.ui.js
 * Navegación básica entre pantallas
 */

import { mutations } from '../state/mutations.js'; // ⬅️ SOLO UNA VEZ, ARRIBA

export function showHomeScreen() {
  document.getElementById('exam-container')?.classList.add('hidden');
  document.getElementById('exam-selection')?.classList.remove('hidden');
}

import { closeResults } from './modals.ui.js';

export function exitExam() {
  // 1️⃣ Cerrar el modal de resultados CORRECTAMENTE
  closeResults();

  // 2️⃣ Limpiar estado del examen
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);

  // 3️⃣ Volver al menú principal
  document.getElementById('exam-container')?.classList.add('hidden');
  document.getElementById('exam-selection')?.classList.remove('hidden');
}

