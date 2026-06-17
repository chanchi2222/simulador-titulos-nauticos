/**
 * js/ui/swipe.ui.js
 * Swipe horizontal entre preguntas en móvil.
 */

import { state } from '../state.js';

let startX = 0;
let startY = 0;
let initialized = false;

const SWIPE_THRESHOLD = 80;
const VERTICAL_THRESHOLD = 50;

function getCurrentCardIndex() {
  const cards = document.querySelectorAll('[id^="question-card-"]');
  if (!cards.length) return -1;

  const center = window.innerHeight / 2;
  let closest = 0;
  let minDist = Infinity;

  cards.forEach((card, i) => {
    const rect = card.getBoundingClientRect();
    const dist = Math.abs(rect.top + rect.height / 2 - center);
    if (dist < minDist) { minDist = dist; closest = i; }
  });

  return closest;
}

function scrollToCard(index) {
  const cards = document.querySelectorAll('[id^="question-card-"]');
  if (index >= 0 && index < cards.length) {
    cards[index].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function initSwipeNavigation() {
  if (initialized) return;
  initialized = true;

  const container = document.getElementById('options-container');
  if (!container) return;

  container.addEventListener('touchstart', (e) => {
    if (state.exam.mode !== 'exam') return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  container.addEventListener('touchend', (e) => {
    if (state.exam.mode !== 'exam') return;

    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const diffX = endX - startX;
    const diffY = Math.abs(endY - startY);

    // Ignore if vertical scroll is dominant
    if (diffY > VERTICAL_THRESHOLD) return;

    if (Math.abs(diffX) < SWIPE_THRESHOLD) return;

    const current = getCurrentCardIndex();
    if (current === -1) return;

    if (diffX < 0) {
      // Swipe left = next question
      scrollToCard(current + 1);
    } else {
      // Swipe right = previous question
      scrollToCard(current - 1);
    }
  }, { passive: true });
}
