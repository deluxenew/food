import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../../../app/services/api/endpoints/orders';
import type { BackendOrderResponse } from '../../../app/services/api/backend-types';

const apiFetch = vi.fn();
const apiFetchList = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  apiFetchList: (...args: unknown[]) => apiFetchList(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapOrder: (row: BackendOrderResponse, tenantSlug: string) => ({ id: row.id, tenantSlug }),
  toOrderStatus: (status: string) => status,
  toCreateOrderBody: vi.fn(),
}));

beforeEach(() => {
  apiFetch.mockReset();
  apiFetchList.mockReset();
});

describe('ordersApi.list пагинация (P2-5)', () => {
  it('собирает все страницы до hasMore=false', async () => {
    apiFetchList
      .mockResolvedValueOnce({
        items: [{ id: 'o1' }, { id: 'o2' }] as BackendOrderResponse[],
        meta: { page: 1, hasMore: true },
      })
      .mockResolvedValueOnce({ items: [{ id: 'o3' }] as BackendOrderResponse[], meta: { page: 2, hasMore: false } });

    const orders = await ordersApi.list('demo-shaurma');

    expect(orders).toHaveLength(3);
    expect(apiFetchList).toHaveBeenCalledTimes(2);
    expect(apiFetchList.mock.calls[1]![1]['query']).toMatchObject({ page: 2, pageSize: 100 });
  });

  it('одна страница без meta.hasMore — один запрос', async () => {
    apiFetchList.mockResolvedValueOnce({ items: [{ id: 'o1' }] as BackendOrderResponse[], meta: {} });

    const orders = await ordersApi.list('demo-shaurma');

    expect(orders).toHaveLength(1);
    expect(apiFetchList).toHaveBeenCalledTimes(1);
  });

  it('вечный hasMore обрывается страховочным потолком (50 страниц)', async () => {
    apiFetchList.mockResolvedValue({ items: [{ id: 'o' }] as BackendOrderResponse[], meta: { hasMore: true } });

    const orders = await ordersApi.list('demo-shaurma');

    expect(apiFetchList).toHaveBeenCalledTimes(50);
    expect(orders).toHaveLength(50);
  });
});
