/**
 * js/ui/navigation.ui.js
 * Navegación mejorada con transiciones suaves entre pantallas
 */

import { mutations } from '../state/mutations.js';
import { closeResults } from './modals.ui.js';

// Duración de transiciones en ms
const TRANSITION_DURATION = 300;

/**
 * Transición de fade-out
 * @param {HTMLElement} element - Elemento a ocultar
 * @returns {Promise} - Resuelve cuando termina la animación
 */
function fadeOut(element) {
  if (!element) return Promise.resolve();

  return new Promise(resolve => {
    element.style.transition = `opacity ${TRANSITION_DURATION}ms ease-out, transform ${TRANSITION_DURATION}ms ease-out`;
    element.style.opacity = '0';
    element.style.transform = 'translateY(-20px)';

    setTimeout(() => {
      element.classList.add('hidden');
      element.style.opacity = '';
      element.style.transform = '';
      resolve();
    }, TRANSITION_DURATION);
  });
}

/**
 * Transición de fade-in
 * @param {HTMLElement} element - Elemento a mostrar
 * @returns {Promise} - Resuelve cuando termina la animación
 */
function fadeIn(element) {
  if (!element) return Promise.resolve();

  return new Promise(resolve => {
    element.classList.remove('hidden');
    element.style.opacity = '0';
    element.style.transform = 'translateY(20px)';
    element.style.transition = `opacity ${TRANSITION_DURATION}ms ease-out, transform ${TRANSITION_DURATION}ms ease-out`;

    // Force reflow para que la transición funcione
    element.offsetHeight;

    requestAnimationFrame(() => {
      element.style.opacity = '1';
      element.style.transform = 'translateY(0)';

      setTimeout(() => {
        element.style.opacity = '';
        element.style.transform = '';
        element.style.transition = '';
        resolve();
      }, TRANSITION_DURATION);
    });
  });
}

/**
 * Muestra la pantalla home con transición suave
 */
export async function showHomeScreen() {
  const examContainer = document.getElementById('exam-container');
  const examSelection = document.getElementById('exam-selection');

  // Fade out exam, fade in home
  await fadeOut(examContainer);
  await fadeIn(examSelection);

  // Scroll suave al top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Muestra la pantalla de examen con transición suave
 */
export async function showExamScreen() {
  const examContainer = document.getElementById('exam-container');
  const examSelection = document.getElementById('exam-selection');

  // Fade out home, fade in exam
  await fadeOut(examSelection);
  await fadeIn(examContainer);

  // Scroll suave al top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Sale del examen con transición suave
 */
export async function exitExam() {
  // 1️⃣ Cerrar el modal de resultados CORRECTAMENTE
  closeResults();

  // 2️⃣ Limpiar estado del examen
  mutations.resetExamState();
  mutations.resetSurvival();
  mutations.setExamMode(null);

  // 3️⃣ Volver al menú principal con transición
  await showHomeScreen();
}

/**
 * Transición genérica entre dos pantallas
 * @param {string} fromId - ID del elemento a ocultar
 * @param {string} toId - ID del elemento a mostrar
 */
export async function transitionScreen(fromId, toId) {
  const fromElement = document.getElementById(fromId);
  const toElement = document.getElementById(toId);

  await fadeOut(fromElement);
  await fadeIn(toElement);
}
