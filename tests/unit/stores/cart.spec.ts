import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCartStore } from '../../../app/stores/cart';
import type { CartModifier } from '../../../app/types/domains/orders';

const CHEESE: CartModifier = { modifierId: 'grp-cheese', optionId: 'mod-cheese', name: 'Сыр', priceDelta: 5000 };
const SAUCE: CartModifier = { modifierId: 'grp-sauce', optionId: 'mod-sauce', name: 'Соус', priceDelta: 0 };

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

  it('P3-7b: lineId — уникальные UUID после гидратации старыми данными', () => {
    const cart = useCartStore();
    // Старые persisted-данные могли содержать lineId вида "line-1".
    cart.$patch({ items: [{ lineId: 'line-1', productId: 'p1', name: 'Старая', slug: 'p1', quantity: 1, unitPrice: 1000, imageUrl: null, modifiers: [], note: null }], channel: 'pickup', promoCode: null, promoRate: 0, deliveryFee: 0 });
    cart.addItem({ productId: 'p2', name: 'Новая', basePrice: 2000 });

    const ids = cart.items.map((item) => item.lineId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids[1]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu);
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

  it('applyPromoQuote: серверная скидка (FIXED в копейках) перекрывает локальный процент', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    // 100 ₽ скидки при subtotal 100 ₽ — локальной ставки здесь нет,
    // значение приходит с сервера (discountKopecks).
    cart.applyPromoQuote({ code: 'sale10', discountKopecks: 1_500 });

    expect(cart.promoCode).toBe('SALE10');
    expect(cart.promoRate).toBe(0);
    expect(cart.discount).toBe(1_500);
    expect(cart.total).toBe(8_500);
  });

  it('applyPromoQuote → clearPromo сбрасывает и код, и серверную скидку', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });
    cart.applyPromoQuote({ code: 'SALE10', discountKopecks: 1_000 });

    cart.clearPromo();

    expect(cart.promoCode).toBeNull();
    expect(cart.promoDiscount).toBeNull();
    expect(cart.discount).toBe(0);
  });

  it('повторный applyPromoCode после quote возвращает локальный расчёт (override снят)', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25_000 }, 2);
    cart.applyPromoQuote({ code: 'SALE10', discountKopecks: 999 });
    expect(cart.discount).toBe(999);

    expect(cart.applyPromoCode('shawarma10')).toBe(true);
    expect(cart.promoDiscount).toBeNull();
    expect(cart.discount).toBe(5_000);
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