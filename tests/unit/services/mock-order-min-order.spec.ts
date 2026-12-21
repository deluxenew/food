import { describe, expect, it } from 'vitest';
import { orderRepository } from '../../../app/services/mock/repositories/orderRepository';
import { orders } from '../../../app/services/mock/data/orders';
import type { CartItem, CheckoutRequest } from '../../../app/types/domains/orders';

/**
 * F1: mock-паритет backend — доставка ниже минимальной суммы зоны
 * (demo-shaurma dz-1 = 300 ₽) → MockApiError 422 с details {minOrder, subtotal}.
 */

function cartItem(quantity = 1): CartItem {
  return {
    lineId: 'line-min',
    productId: 'prod-1',
    name: 'Шаурма',
    slug: 'shawarma',
    quantity,
    unitPrice: 25_000,
    imageUrl: null,
    modifiers: [],
    note: null,
  };
}

const delivery: CheckoutRequest = { channel: 'delivery' };

describe('orderRepository.create (минимальная сумма доставки)', () => {
  it('корзина ниже минимума зоны → 422 с details.minOrder', async () => {
    await expect(orderRepository.create('demo-shaurma', [cartItem()], delivery)).rejects.toMatchObject({
      name: 'MockApiError',
      status: 422,
      details: { minOrder: '300.00', subtotal: '250.00' },
    });
  });

  it('корзина не ниже минимума → заказ создаётся', async () => {
    const order = await orderRepository.create('demo-shaurma', [cartItem(2)], delivery);
    try {
      expect(order.subtotal).toBe(50_000);
    } finally {
      orders.shift();
    }
  });

  it('самовывоз без минимальной суммы проходит при любой сумме', async () => {
    const order = await orderRepository.create('demo-shaurma', [cartItem()], { channel: 'pickup' });
    try {
      expect(order.channel).toBe('pickup');
    } finally {
      orders.shift();
    }
  });

  it('промокод может уронить оплачиваемую сумму ниже минимума → 422', async () => {
    // 250 ₽ − 10% (SHAWARMA10) = 225 ₽ < 300 ₽ → 422 (как backend).
    await expect(
      orderRepository.create('demo-shaurma', [cartItem()], { ...delivery, promoCode: 'shawarma10' }),
    ).rejects.toMatchObject({ name: 'MockApiError', status: 422 });
  });
});