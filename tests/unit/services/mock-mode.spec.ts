/**
 * Юнит: S10 — переключатель mock/real.
 * shouldEnableMocks (чистая логика): в production mock принудительно выключен;
 * в dev/test — boolean/string как привычно.
 * isMockMode: wiring через globalThis.useRuntimeConfig (как в http.spec) +
 * предупреждение при попытке включить mocks в prod-контексте.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMockMode, shouldEnableMocks } from '../../../app/services/mock/mockMode';

type Globals = typeof globalThis & {
  useRuntimeConfig?: () => { public: { enableMocks: unknown } };
};
const g = globalThis as Globals;

afterEach(() => {
  delete g.useRuntimeConfig;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('shouldEnableMocks (S10)', () => {
  it('production: mock выключен при любом значении флага', () => {
    expect(shouldEnableMocks(true, true)).toBe(false);
    expect(shouldEnableMocks('true', true)).toBe(false);
    expect(shouldEnableMocks(false, true)).toBe(false);
  });

  it('не-prod: boolean-флаг проходит как есть', () => {
    expect(shouldEnableMocks(true, false)).toBe(true);
    expect(shouldEnableMocks(false, false)).toBe(false);
  });

  it('не-prod: строка "true" (без учёта регистра) → mock включён', () => {
    expect(shouldEnableMocks('true', false)).toBe(true);
    expect(shouldEnableMocks('TRUE', false)).toBe(true);
    expect(shouldEnableMocks('false', false)).toBe(false);
    expect(shouldEnableMocks(undefined, false)).toBe(false);
  });
});

describe('isMockMode (S10)', () => {
  it('test/dev окружение (PROD=false): enableMocks=true → mock включён', () => {
    expect(import.meta.env.PROD).toBe(false); // фиксация допущения vitest
    g.useRuntimeConfig = () => ({ public: { enableMocks: true } });
    expect(isMockMode()).toBe(true);
    g.useRuntimeConfig = () => ({ public: { enableMocks: false } });
    expect(isMockMode()).toBe(false);
  });

  it('prod-контекст: mock выключен + предупреждение (один раз)', () => {
    vi.stubEnv('PROD', 'true'); // truthy — как в production-сборке
    g.useRuntimeConfig = () => ({ public: { enableMocks: true } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(isMockMode()).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    // повторный вызов — без дубля предупреждения
    expect(isMockMode()).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('prod-контекст + enableMocks=false → без предупреждения', () => {
    vi.stubEnv('PROD', 'true');
    g.useRuntimeConfig = () => ({ public: { enableMocks: false } });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(isMockMode()).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });
});