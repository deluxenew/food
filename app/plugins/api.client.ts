/**
 * Плагин API: логирует режим mock/real один раз при инициализации (logger,
 * dev-only). N9-7: мёртвый $api-провайдер удалён — потребители импортируют
 * apiFetch/apiFetchList напрямую (composables/useApi.ts), $api нигде не используется.
 */

import { isMockMode } from '../services/mock/mockMode';
import { logger } from '../utils/logger';

export default defineNuxtPlugin(() => {
  if (import.meta.client) {
    logger.info(`[api] mode: ${isMockMode() ? 'mock' : 'real API'}`);
  }
});