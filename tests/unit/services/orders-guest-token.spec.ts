import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../../../app/services/api/endpoints/orders';
import type { BackendOrderResponse } from '../../../app/services/api/backend-types';

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
}));

/** In-memory Storage — мок localStorage для node-окружения Vitest. */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

function backendOrder(overrides: Partial<BackendOrderResponse> = {}): BackendOrderResponse {
  return {
    id: 'order-1',
    orderNumber: 1001,
    status: 'CREATED',
    orderType: 'TAKEAWAY',
    subtotal: '500.00',
    discount: '0.00',
    deliveryFee: '0.00',
    total: '500.00',
    comment: null,
    deliveryAddress: null,
    version: 1,
    customerName: null,
    customerPhone: null,
    // T07: аддитивные поля ответа заказа.
    scheduledAt: null,
    tableId: null,
    tableLabel: null,
    promoCode: null,
    createdAt: '2026-12-13T10:00:00.000Z',
    items: [
      { id: 'i1', productId: 'p1', name: 'Шаурма', quantity: 2, unitPrice: '250.00', totalPrice: '500.00', comment: null },
    ],
    ...overrides,
  };
}

function forbidden(): Error & { status?: number } {
  const error = new Error('Forbidden') as Error & { status?: number };
  error.status = 403;
  return error;
}

beforeEach(() => {
  apiFetch.mockReset();
  globalThis.localStorage = new MemoryStorage();
});

describe('ordersApi.getById — гостевой токен', () => {
  it('guestToken из URL: первый запрос с query.token, токен сохраняется', async () => {
    apiFetch.mockResolvedValueOnce(backendOrder());
    const order = await ordersApi.getById('demo-shaurma', 'order-1', { guestToken: 'tok-url' });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ query: { token: 'tok-url' } });
    expect(order.id).toBe('order-1');
    expect(globalThis.localStorage.getItem('sp_order_token_order-1')).toBe('tok-url');
  });

  it('guestToken не подошёл → fallback: обычный запрос, при 403 ретрай с сохранённым токеном', async () => {
    apiFetch
      .mockRejectedValueOnce(forbidden()) // попытка с query.token
      .mockRejectedValueOnce(forbidden()) // обычный запрос
      .mockResolvedValueOnce(backendOrder()); // ретрай с сохранённым токеном
    globalThis.localStorage.setItem('sp_order_token_order-1', 'tok-saved');

    const order = await ordersApi.getById('demo-shaurma', 'order-1', { guestToken: 'tok-bad' });

    expect(apiFetch).toHaveBeenCalledTimes(3);
    expect(apiFetch.mock.calls[2]![1]).toMatchObject({ query: { token: 'tok-saved' } });
    expect(order.id).toBe('order-1');
  });

  it('без guestToken, но токен в localStorage: первый запрос С токеном (F2: без 403-рокунда)', async () => {
    apiFetch.mockResolvedValueOnce(backendOrder());
    globalThis.localStorage.setItem('sp_order_token_order-1', 'tok-saved');

    const order = await ordersApi.getById('demo-shaurma', 'order-1');

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ query: { token: 'tok-saved' } });
    expect(order.id).toBe('order-1');
  });

  it('сохранённый токен истёк → fallback: безтокенный запрос (клиент с JWT) проходит', async () => {
    apiFetch
      .mockRejectedValueOnce(forbidden()) // попытка с сохранённым токеном
      .mockResolvedValueOnce(backendOrder()); // без токена — успешна
    globalThis.localStorage.setItem('sp_order_token_order-1', 'tok-expired');

    const order = await ordersApi.getById('demo-shaurma', 'order-1');

    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(apiFetch.mock.calls[1]![1]).not.toHaveProperty('query');
    expect(order.id).toBe('order-1');
  });

  it('без токенов: 403 пробрасывается, ретрай не выполняется', async () => {
    apiFetch.mockRejectedValueOnce(forbidden());
    await expect(ordersApi.getById('demo-shaurma', 'order-1')).rejects.toThrow('Forbidden');
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});