/** Плагин API: предоставляет единый клиент и логирует режим mock/real. */

import { apiFetch } from '../services/api/http';
import { isMockMode } from '../services/mock/mockMode';
import { logger } from '../utils/logger';

export default defineNuxtPlugin(() => {
  const mock = isMockMode();
  if (import.meta.client) {
    logger.info(`[api] mode: ${mock ? 'mock' : 'real API'}`);
  }
  return {
    provide: {
      api: {
        fetch: apiFetch,
        isMock: mock,
      },
    },
  };
});