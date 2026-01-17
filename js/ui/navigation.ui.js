/**
 * js/ui/navigation.ui.js
 * Navegación básica entre pantallas
 */

import { mutations } from '../state/mutations.js'; // ⬅️ SOLO UNA VEZ, ARRIBA

import { closeResults } from './modals.ui.js';

export function showHomeScreen() {
  const examContainer = document.getElementById('exam-container');
  const examSelection = document.getElementById('exam-selection');
  
  // Mostrar HOME
  examContainer?.classList.add('hidden');
  examSelection?.classList.remove('hidden');
}

export function exitExam() {
  // 1️⃣ Cerrar el modal de resultados CORRECTAMENTE
  closeResults();

  // 2️⃣ Limpiar estado del examen
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);

  // 3️⃣ Volver al menú principal
  showHomeScreen();
}
