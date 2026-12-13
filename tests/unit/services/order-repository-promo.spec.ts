import { describe, expect, it } from 'vitest';
import { orderRepository } from '../../../app/services/mock/repositories/orderRepository';
import { orders } from '../../../app/services/mock/data/orders';
import type { CartItem, CheckoutRequest } from '../../../app/types/domains/orders';

/**
 * P3-7: mock-репозиторий заказов берёт ставки промокодов из единого
 * PROMO_RATES (тот же источник, что и cart-store) — не хардкод.
 */

function cartItem(): CartItem {
  return {
    lineId: 'line-test',
    productId: 'prod-1',
    name: 'Классическая',
    slug: 'classic',
    quantity: 2,
    unitPrice: 25_000,
    imageUrl: null,
    modifiers: [],
    note: null,
  };
}

const checkout: CheckoutRequest = { channel: 'pickup' };

describe('orderRepository.create (промокод)', () => {
  it('известный промокод (регистр не важен) → скидка по PROMO_RATES', async () => {
    const order = await orderRepository.create('demo-shaurma', [cartItem()], { ...checkout, promoCode: 'shawarma10' });
    try {
      expect(order.subtotal).toBe(50_000);
      expect(order.discount).toBe(5_000); // 10%
      expect(order.total).toBe(45_000);
    } finally {
      orders.shift();
    }
  });

  it('неизвестный промокод → без скидки', async () => {
    const order = await orderRepository.create('demo-shaurma', [cartItem()], { ...checkout, promoCode: 'NOPE' });
    try {
      expect(order.discount).toBe(0);
      expect(order.total).toBe(order.subtotal);
    } finally {
      orders.shift();
    }
  });
});