import { describe, expect, it } from 'vitest';
import { checkoutErrorText, minOrderError } from '../../../app/composables/domain/orders/useCheckout';
import type { DeliveryZone } from '../../../app/types/domains/tenant';

/**
 * F1: оформление молча игнорировало 422 «сумма ниже минимальной».
 * Предпроверка корзины + маппинг details.minOrder в понятный текст.
 */

const ZONES: DeliveryZone[] = [
  { id: 'dz-1', name: 'Центр', deliveryFee: 0, minOrderAmount: 30_000, estimatedMinutes: 30 },
  { id: 'dz-2', name: 'Северный район', deliveryFee: 15_000, minOrderAmount: 80_000, estimatedMinutes: 45 },
];

describe('minOrderError (предпроверка до POST)', () => {
  it('доставка ниже минимума зоны → сообщение с суммой', () => {
    const message = minOrderError(25_000, 0, ZONES, 'delivery');
    expect(message).toContain('Минимальная сумма доставки');
    expect(message).toContain('300,00');
  });

  it('сумма достаточна → null', () => {
    expect(minOrderError(30_000, 0, ZONES, 'delivery')).toBeNull();
  });

  it('промокод учитывается: subtotal 400 ₽ − скидка 150 ₽ < 300 ₽ → ошибка', () => {
    expect(minOrderError(40_000, 15_000, ZONES, 'delivery')).toContain('Минимальная сумма доставки');
  });

  it('самовывоз и пустые зоны → null (правило только для доставки)', () => {
    expect(minOrderError(1_000, 0, ZONES, 'pickup')).toBeNull();
    expect(minOrderError(1_000, 0, [], 'delivery')).toBeNull();
  });
});

describe('checkoutErrorText (маппинг 422 с details)', () => {
  it('details.minOrder "300.00" → понятная сумма для доставки', () => {
    const error = { message: 'Сумма заказа ниже минимальной', details: { minOrder: '300.00', subtotal: '250.00' } };
    expect(checkoutErrorText(error, 'delivery')).toContain('Минимальная сумма доставки — 300,00');
  });

  it('детали без minOrder → сообщение ошибки', () => {
    const error = { message: 'Товар недоступен', details: { productId: 'p1' } };
    expect(checkoutErrorText(error, 'delivery')).toBe('Товар недоступен');
  });

  it('обычная ошибка → message; без message → общий текст', () => {
    expect(checkoutErrorText(new Error('Сеть недоступна'), 'pickup')).toBe('Сеть недоступна');
    expect(checkoutErrorText('строка', 'pickup')).toBe('Не удалось оформить заказ');
  });
});