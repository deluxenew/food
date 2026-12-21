/**
 * Переключатель mock/real.
 * NUXT_PUBLIC_ENABLE_MOCKS=true → все доменные сервисы отдают mock-данные.
 */

export function isMockMode(): boolean {
  const config = useRuntimeConfig();
  const raw: unknown = config.public.enableMocks;
  if (typeof raw === 'boolean') return raw;
  return String(raw).toLowerCase() === 'true';
}

/** Маленькая задержка, чтобы UI-состояния загрузки были видимы. */
export function simulateLatency(ms = 120): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class MockNotFoundError extends Error {
  constructor(resource: string) {
    super(`Mock resource not found: ${resource}`);
    this.name = 'MockNotFoundError';
  }
}

/** Ошибка mock-API с HTTP-статусом (для маппинга 404/409/422 в UI). */
export class MockApiError extends Error {
  readonly status: number;
  /** Details как у backend-конверта {error:{code,message,details}} — паритет UI-маппинга. */
  readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = 'MockApiError';
    this.status = status;
    this.details = details;
  }
}