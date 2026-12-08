/**
 * js/services/executeAction.service.js
 * Ejecuta acciones protegidas de forma segura
 */

import { canPerformAction, incrementUsage } from './protectedActions.service.js';
import { logger } from '../utils/logger.js';

export async function executeProtectedAction(type, actionFn) {
  if (!canPerformAction(type)) return;

  try {
    await actionFn();
    incrementUsage(type);
  } catch (e) {
    logger.error(`❌ Error ejecutando acción (${type})`, e);
  }
}
