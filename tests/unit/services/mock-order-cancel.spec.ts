import { describe, expect, it } from 'vitest';
import { orderRepository } from '../../../app/services/mock/repositories/orderRepository';
import { MockApiError } from '../../../app/services/mock/mockMode';
import { orders } from '../../../app/services/mock/data/orders';
import type { CartItem, Order } from '../../../app/types/domains/orders';

/** R1.5b: mock-паритет отмены заказа клиентом (409/422/404, refund, version). */
const TENANT = 'demo-shaurma';
const items: CartItem[] = [
  {
    lineId: 'l-1',
    productId: 'pr-1',
    name: 'Шаурма',
    slug: 'shaurma-chicken',
    quantity: 1,
    unitPrice: 32000,
    imageUrl: null,
    modifiers: [],
    note: null,
  },
];

async function expectStatus(promise: Promise<unknown>, status: number): Promise<void> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(MockApiError);
    expect((error as MockApiError).status).toBe(status);
    return;
  }
  throw new Error(`Ожидалась ошибка ${status}`);
}

async function freshOrder(paymentMethodId?: string): Promise<Order> {
  return orderRepository.create(TENANT, items, {
    channel: 'pickup',
    customerName: 'Клиент',
    customerPhone: '+7 900 000-00-00',
    ...(paymentMethodId ? { paymentMethodId } : {}),
  });
}

describe('orderRepository.cancelByCustomer (R1.5b mock)', () => {
  it('CREATED → CANCELLED, version+1, refund для оплаченного', async () => {
    const order = await freshOrder('card');
    const beforeVersion = order.version ?? 1;
    const cancelled = await orderRepository.cancelByCustomer(TENANT, order.id, 'Передумал');
    expect(cancelled).toMatchObject({ status: 'cancelled', paymentStatus: 'refunded' });
    expect(cancelled.version).toBe(beforeVersion + 1);
    // Повторная отмена — 409 (статус уже терминальный).
    await expectStatus(orderRepository.cancelByCustomer(TENANT, order.id, 'Ещё раз'), 409);
    orders.splice(orders.indexOf(order), 1);
  });

  it('пустая причина → 422; неверная версия → 409; чужой → 404', async () => {
    const order = await freshOrder();
    await expectStatus(orderRepository.cancelByCustomer(TENANT, order.id, '  '), 422);
    await expectStatus(orderRepository.cancelByCustomer(TENANT, order.id, 'Ок', { version: 99 }), 409);
    await expectStatus(orderRepository.cancelByCustomer('other-tenant', order.id, 'Ок'), 404);
    orders.splice(orders.indexOf(order), 1);
  });
});
