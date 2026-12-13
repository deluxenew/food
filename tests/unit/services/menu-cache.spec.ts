import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { menuApi, invalidateMenuCache } from '../../../app/services/api/endpoints/menu';
import type { BackendMenuCategory } from '../../../app/services/api/backend-types';

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapMenuCategory: (row: BackendMenuCategory) => ({ id: row.id }),
  flattenPublicMenu: () => [],
  mapProductRow: vi.fn(() => ({ id: 'p1' })),
}));

const SLUG = 'demo-shaurma';
const ROWS: BackendMenuCategory[] = [{ id: 'c1' } as BackendMenuCategory];

beforeEach(() => {
  vi.useFakeTimers();
  apiFetch.mockReset();
  apiFetch.mockResolvedValue(ROWS);
  invalidateMenuCache(SLUG);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('menu-cache (P2-3)', () => {
  it('параллельные запросы дедуплицируются — один fetch на tenant', async () => {
    const [a, b] = await Promise.all([menuApi.getCategories(SLUG), menuApi.getCategories(SLUG)]);

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
  });

  it('кэш живёт TTL 30s: сразу — без fetch, после TTL — повторный fetch', async () => {
    await menuApi.getCategories(SLUG);
    expect(apiFetch).toHaveBeenCalledTimes(1);

    await menuApi.getCategories(SLUG);
    expect(apiFetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(30_001);
    await menuApi.getCategories(SLUG);
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it('кэш per-tenant: другой slug не читает чужую запись', async () => {
    await menuApi.getCategories(SLUG);
    await menuApi.getCategories('costroma-grill');

    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it('invalidateMenuCache сбрасывает запись — следующий запрос идёт заново', async () => {
    await menuApi.getCategories(SLUG);
    invalidateMenuCache(SLUG);
    await menuApi.getCategories(SLUG);

    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it('ошибка не кэшируется — следующий запрос повторяет fetch', async () => {
    apiFetch.mockRejectedValueOnce(new Error('network'));

    await expect(menuApi.getCategories(SLUG)).rejects.toThrow('network');
    await menuApi.getCategories(SLUG);

    expect(apiFetch).toHaveBeenCalledTimes(2);
  });

  it('toggleStopList инвалидирует кэш тенанта', async () => {
    await menuApi.getCategories(SLUG);
    expect(apiFetch).toHaveBeenCalledTimes(1);

    await menuApi.toggleStopList('p1', true, SLUG);
    await menuApi.getCategories(SLUG);

    expect(apiFetch).toHaveBeenCalledTimes(3); // list + PUT + re-list
  });
});
