import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCheckout, type CheckoutFormValues } from '../../../app/composables/domain/orders/useCheckout';
import { useCartStore } from '../../../app/stores/cart';
import type { CheckoutRequest, Order } from '../../../app/types/domains/orders';
import type { PromoValidation } from '../../../app/types/domains/promotions';

/**
 * Промокод в checkout: валидация через promotionsApi перед созданием заказа.
 * Успех — серверная скидка в cart и promoCode в запросе заказа;
 * 422 — промокод сброшен, заказ не создаётся, сообщение показывается форме.
 */

const promoValidate = vi.fn();

vi.mock('../../../app/services/api/endpoints/promotions', () => ({
  promotionsApi: {
    validate: (...args: unknown[]) => promoValidate(...args),
  },
}));

const apiCreate = vi.fn();

vi.mock('../../../app/services/api/endpoints/orders', () => ({
  ordersApi: {
    create: (...args: unknown[]) => apiCreate(...args),
    list: vi.fn(),
    getById: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

const SLUG = 'demo-shaurma';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'order-1',
    tenantSlug: SLUG,
    number: 1001,
    channel: 'pickup',
    status: 'created',
    paymentStatus: 'pending',
    items: [],
    subtotal: 10_000,
    deliveryFee: 0,
    discount: 0,
    total: 10_000,
    currency: 'RUB',
    customerName: null,
    customerPhone: null,
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:00:00.000Z',
    ...overrides,
  };
}

const VALID: CheckoutFormValues = {
  customerName: 'Иван',
  customerPhone: '+79991234567',
  deliveryAddress: '',
  promoCode: '',
  paymentMethodId: '',
  note: '',
};

const FIXED_QUOTE: PromoValidation = {
  valid: true,
  code: 'SALE10',
  promotionId: 'promo-1',
  promoCodeId: 'code-1',
  type: 'FIXED',
  discountKopecks: 1_500,
};

beforeEach(() => {
  setActivePinia(createPinia());
  promoValidate.mockReset();
  apiCreate.mockReset();
  apiCreate.mockResolvedValue(makeOrder());
});

describe('useCheckout — промокод', () => {
  it('успешный validate: скидка применена, promoCode доезжает до payload заказа', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });
    promoValidate.mockResolvedValueOnce(FIXED_QUOTE);
    apiCreate.mockResolvedValueOnce(makeOrder({ promoCode: 'SALE10', discount: 1_500, total: 8_500 }));

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({ ...VALID, promoCode: ' sale10 ' });

    expect(result.order).not.toBeNull();
    expect(result.error).toBeUndefined();

    // В validate уходят очищенный код и актуальные суммы корзины (копейки).
    expect(promoValidate).toHaveBeenCalledTimes(1);
    expect(promoValidate).toHaveBeenCalledWith(SLUG, {
      code: 'sale10',
      subtotalKopecks: 10_000,
      deliveryFeeKopecks: 0,
    });

    // Канонический код и серверная скидка зафиксированы в cart.
    expect(cart.promoCode).toBe('SALE10');
    expect(cart.discount).toBe(1_500);

    // ordersApi.create(slug, items, checkoutRequest, idempotencyKey):
    // checkoutRequest — третий аргумент.
    expect(apiCreate).toHaveBeenCalledTimes(1);
    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.promoCode).toBe('SALE10');
  });

  it('422 validate {message}: промо не применён, заказ не создаётся, сообщение возвращено', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });
    promoValidate.mockRejectedValueOnce(new Error('Промокод недействителен'));

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({ ...VALID, promoCode: 'BADCODE' });

    expect(result.order).toBeNull();
    expect(result.error).toBe('Промокод недействителен');
    expect(cart.promoCode).toBeNull();
    expect(cart.promoDiscount).toBeNull();
    expect(cart.discount).toBe(0);
    expect(apiCreate).not.toHaveBeenCalled();
  });

  it('пустое поле и нет промо в корзине: validate не вызывается, promoCode не передаётся', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({ ...VALID, promoCode: '   ' });

    expect(result.order).not.toBeNull();
    expect(promoValidate).not.toHaveBeenCalled();
    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.promoCode).toBeUndefined();
  });

  it('пустое поле, но промо уже применён (гидратация): promoCode сохраняется и уходит в заказ', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 50_000 });
    // Такое состояние восстанавливает cart-persist после перезагрузки.
    cart.applyPromoCode('SHAWARMA10');
    expect(cart.promoCode).toBe('SHAWARMA10');

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({ ...VALID, promoCode: '' });

    expect(result.order).not.toBeNull();
    expect(promoValidate).not.toHaveBeenCalled();
    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.promoCode).toBe('SHAWARMA10');
  });

  it('доставка: в validate уходит deliveryFee корзины; FREE_DELIVERY скидка применяется', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });
    cart.setChannel('delivery');
    cart.setDeliveryFee(2_000);
    promoValidate.mockResolvedValueOnce({
      ...FIXED_QUOTE,
      code: 'FREE',
      type: 'FREE_DELIVERY',
      discountKopecks: 2_000,
    });

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({
      ...VALID,
      promoCode: 'FREE',
      deliveryAddress: 'ул. Ленина, 1',
    });

    expect(result.order).not.toBeNull();
    expect(promoValidate).toHaveBeenCalledWith(
      SLUG,
      expect.objectContaining({ deliveryFeeKopecks: 2_000 }),
    );
    expect(cart.discount).toBe(2_000);
    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.promoCode).toBe('FREE');
  });
});
