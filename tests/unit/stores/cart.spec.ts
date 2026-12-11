import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCartStore } from '../../../app/stores/cart';
import type { CartModifier } from '../../../app/types/domains/orders';

const CHEESE: CartModifier = { optionId: 'mod-cheese', name: 'Сыр', priceDelta: 5000 };
const SAUCE: CartModifier = { optionId: 'mod-sauce', name: 'Соус', priceDelta: 0 };

describe('cart store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('добавляет товар и считает subtotal', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });
    cart.addItem({ productId: 'p2', name: 'Кола', basePrice: 5000 });

    expect(cart.items).toHaveLength(2);
    expect(cart.itemCount).toBe(2);
    expect(cart.subtotal).toBe(30000);
    expect(cart.total).toBe(30000);
  });

  it('учитывает модификаторы в цене позиции', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000, modifiers: [CHEESE, SAUCE] }, 2);

    expect(cart.items[0]?.unitPrice).toBe(30000);
    expect(cart.subtotal).toBe(60000);
  });

  it('объединяет одинаковые позиции (товар + модификаторы)', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000, modifiers: [CHEESE] });
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000, modifiers: [CHEESE] });

    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.quantity).toBe(2);
  });

  it('не объединяет позиции с разными модификаторами', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000, modifiers: [CHEESE] });
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });

    expect(cart.items).toHaveLength(2);
  });

  it('применяет промокод и считает скидку', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 }, 2);

    expect(cart.applyPromoCode('shawarma10')).toBe(true);
    expect(cart.promoCode).toBe('SHAWARMA10');
    expect(cart.discount).toBe(5000);
    expect(cart.total).toBe(45000);
  });

  it('неизвестный промокод не даёт скидку', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });

    expect(cart.applyPromoCode('UNKNOWN')).toBe(false);
    expect(cart.discount).toBe(0);
    expect(cart.promoCode).toBeNull();
  });

  it('добавляет доставку к total только для канала delivery', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });
    cart.setDeliveryFee(7000);

    expect(cart.total).toBe(25000); // pickup

    cart.setChannel('delivery');
    expect(cart.total).toBe(32000);
  });

  it('decrement до нуля удаляет позицию', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });
    const lineId = cart.items[0]?.lineId ?? '';

    cart.decrement(lineId);
    expect(cart.items).toHaveLength(0);
    expect(cart.isEmpty).toBe(true);
  });

  it('increment/decrement/setQuantity работают с количеством', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10000 });
    const lineId = cart.items[0]?.lineId ?? '';

    cart.increment(lineId);
    cart.increment(lineId);
    expect(cart.items[0]?.quantity).toBe(3);

    cart.setQuantity(lineId, 1);
    expect(cart.items[0]?.quantity).toBe(1);
  });

  it('clear сбрасывает корзину после заказа', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });
    cart.applyPromoCode('SHAWARMA10');
    cart.setChannel('delivery');
    cart.setDeliveryFee(7000);

    cart.clear();

    expect(cart.isEmpty).toBe(true);
    expect(cart.promoCode).toBeNull();
    expect(cart.channel).toBe('pickup');
    expect(cart.deliveryFee).toBe(0);
  });
});