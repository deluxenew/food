import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ordersApi } from '../../../app/services/api/endpoints/orders';
import { orderRepository } from '../../../app/services/mock/repositories/orderRepository';

/**
 * submitReview (POST /tenant/reviews — лента отзывов точки, в отличие от
 * rateOrder = рейтинг курьера): mock-режим пишет в orderRepository;
 * real-режим шлёт orderId/rating + опциональные text/customerName/
 * orderAccessToken (blank значения в тело не кладём).
 */

const { mockModeState } = vi.hoisted(() => ({ mockModeState: { value: false } }));
const apiFetch = vi.fn();

vi.mock('../../../app/services/mock/mockMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../app/services/mock/mockMode')>();
  return { ...actual, isMockMode: () => mockModeState.value };
});

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  apiFetchList: vi.fn(),
}));

beforeEach(() => {
  apiFetch.mockReset();
  mockModeState.value = false;
});

describe('ordersApi.submitReview (mock)', () => {
  it('звёзды + текст фиксируются, оценка заказа читается', async () => {
    mockModeState.value = true;

    await ordersApi.submitReview('demo-shaurma', {
      orderId: 'ord-review-1',
      rating: 5,
      text: 'Всё отлично!',
    });

    await expect(orderRepository.getRating('ord-review-1')).resolves.toBe(5);
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('ordersApi.submitReview (real)', () => {
  it('полный ввод: text/customerName/token в теле POST /tenant/reviews', async () => {
    apiFetch.mockResolvedValueOnce({ data: {} });

    await ordersApi.submitReview('demo-shaurma', {
      orderId: 'ord-1',
      rating: 4,
      text: 'Доставка вовремя',
      customerName: 'Иван',
      orderAccessToken: 'tok-1',
    });

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![0]).toBe('/tenant/reviews');
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({
      tenantSlug: 'demo-shaurma',
      method: 'POST',
      body: {
        orderId: 'ord-1',
        rating: 4,
        text: 'Доставка вовремя',
        customerName: 'Иван',
        orderAccessToken: 'tok-1',
      },
    });
  });

  it('blank text/customerName/token в тело не попадают', async () => {
    apiFetch.mockResolvedValueOnce({ data: {} });

    await ordersApi.submitReview('demo-shaurma', {
      orderId: 'ord-2',
      rating: 3,
      text: '   ',
      customerName: '',
      orderAccessToken: undefined,
    });

    const opts = apiFetch.mock.calls[0]![1] as { body: Record<string, unknown> };
    expect(opts.body).toEqual({ orderId: 'ord-2', rating: 3 });
  });
});