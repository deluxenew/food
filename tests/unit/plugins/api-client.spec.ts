import { describe, expect, it, vi } from 'vitest';

/**
 * N9-7: плагин api.client больше не предоставляет мёртвый $api —
 * результат плагина не содержит provide. Потребители импортируют
 * apiFetch/apiFetchList напрямую (проверено grep: $api не используется).
 */
describe('api.client plugin (N9-7)', () => {
  it('плагин не возвращает provide (мёртвый $api удалён)', async () => {
    vi.stubGlobal('defineNuxtPlugin', (fn: (context?: unknown) => unknown) => fn);
    const mod = await import('../../../app/plugins/api.client');
    const factory = mod.default as unknown as (context?: unknown) => unknown;
    const result = factory({});
    expect(result).toBeUndefined();
    vi.unstubAllGlobals();
  });
});