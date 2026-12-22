/**
 * Переключатель mock/real.
 * NUXT_PUBLIC_ENABLE_MOCKS=true → все доменные сервисы отдают mock-данные.
 *
 * S10: в production-сборке (`import.meta.env.PROD`) mock-режим принудительно
 * ВЫКЛЮЧЕН — демо-данные в проде маскируют реальные ошибки API и подменяют
 * контент; попытка включить mocks в проде логируется предупреждением (один раз).
 */

/** Чистая логика решения mock/real (юнит-тестируема без nuxt-контекста). */
export function shouldEnableMocks(raw: unknown, isProd: boolean): boolean {
  if (isProd) return false;
  if (typeof raw === 'boolean') return raw;
  return String(raw).toLowerCase() === 'true';
}

/** Предупреждение «mocks запрошены, но в проде выключены» — не более раза на контекст. */
let mockProdWarningEmitted = false;

export function isMockMode(): boolean {
  const config = useRuntimeConfig();
  const raw: unknown = config.public.enableMocks;
  const isProd = import.meta.env.PROD;
  if (isProd && !mockProdWarningEmitted && raw !== false && String(raw).toLowerCase() !== 'false') {
    mockProdWarningEmitted = true;
    console.warn(
      '[S10] enableMocks=true в production-сборке проигнорирован: mock-режим принудительно ' +
        'выключен, приложение работает с реальным API.',
    );
  }
  return shouldEnableMocks(raw, isProd);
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