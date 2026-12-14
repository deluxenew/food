import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../../../app/services/api/endpoints/orders';
import { orderRepository } from '../../../app/services/mock/repositories/orderRepository';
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

describe('ordersApi.listPage (R3-2): один запрос страницы + meta', () => {
  it('делает ОДИН запрос и пробрасывает meta страницы', async () => {
    apiFetchList.mockResolvedValueOnce({
      items: [{ id: 'o1' }, { id: 'o2' }] as BackendOrderResponse[],
      meta: { page: 2, pageSize: 20, total: 26, hasMore: true },
    });

    const result = await ordersApi.listPage('demo-shaurma', { page: 2, pageSize: 20 });

    expect(apiFetchList).toHaveBeenCalledTimes(1);
    expect(apiFetchList.mock.calls[0]![1]['query']).toMatchObject({ page: 2, pageSize: 20 });
    expect(result.items.map((order) => order.id)).toEqual(['o1', 'o2']);
    expect(result.meta).toMatchObject({ page: 2, pageSize: 20, total: 26, hasMore: true });
    // Backend не отдал totalPages — вычислен из total/pageSize.
    expect(result.meta.totalPages).toBe(2);
  });

  it('totalPages из meta приоритетнее вычисления; дефолты page/pageSize подставляются', async () => {
    apiFetchList.mockResolvedValueOnce({
      items: [] as BackendOrderResponse[],
      meta: { page: 1, pageSize: 20, total: 5, totalPages: 3, hasMore: false },
    });

    const result = await ordersApi.listPage('demo-shaurma');

    expect(result.meta.totalPages).toBe(3);
    expect(apiFetchList.mock.calls[0]![1]['query']).toMatchObject({ page: 1, pageSize: 20 });
  });
});

describe('orderRepository.listPage (R3-2): mock slice + meta', () => {
  // demo-shaurma: 26 заказов (6 базовых + 20 фоллеров) → pageSize 20 = 2 страницы.
  it('первая страница: 20 элементов и полная meta', async () => {
    const { items, meta } = await orderRepository.listPage('demo-shaurma', { page: 1, pageSize: 20 });
    expect(items).toHaveLength(20);
    expect(meta).toEqual({ page: 1, pageSize: 20, total: 26, totalPages: 2, hasMore: true });
  });

  it('вторая страница: остаток (6) и hasMore=false', async () => {
    const { items, meta } = await orderRepository.listPage('demo-shaurma', { page: 2, pageSize: 20 });
    expect(items).toHaveLength(6);
    expect(meta).toMatchObject({ page: 2, total: 26, totalPages: 2, hasMore: false });
  });

  it('страница за пределами списка — кламп к последней', async () => {
    const { items, meta } = await orderRepository.listPage('demo-shaurma', { page: 99, pageSize: 20 });
    expect(meta.page).toBe(2);
    expect(items).toHaveLength(6);
  });

  it('фильтр по статусу согласован с list() (total по отфильтрованному набору)', async () => {
    const all = await orderRepository.list('demo-shaurma', 'completed');
    const { items, meta } = await orderRepository.listPage('demo-shaurma', { status: 'completed', pageSize: 20 });
    expect(meta.total).toBe(all.length);
    expect(meta.totalPages).toBe(Math.max(1, Math.ceil(all.length / 20)));
    // Порядок тот же, что у list(): свежие сверху, slice совпадает с началом.
    expect(items.map((order) => order.id)).toEqual(all.slice(0, 20).map((order) => order.id));
  });

  it('tenant-изоляция: costroma-grill отдаёт свой один заказ', async () => {
    const { items, meta } = await orderRepository.listPage('costroma-grill');
    expect(items.map((order) => order.id)).toEqual(['ord-7']);
    expect(meta).toMatchObject({ page: 1, pageSize: 20, total: 1, totalPages: 1, hasMore: false });
  });
});
