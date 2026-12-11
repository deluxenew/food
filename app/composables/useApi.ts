/** Доступ к API-слою: real $fetch + флаг mock-режима. */

import { apiFetch } from '../services/api/http';
import { isMockMode } from '../services/mock/mockMode';

export function useApi() {
  const config = useRuntimeConfig();
  return {
    apiFetch,
    isMockMode,
    apiBaseUrl: config.public.apiBaseUrl,
  };
}