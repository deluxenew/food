import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCheckout } from '../../../app/composables/domain/orders/useCheckout';
import { useCartStore } from '../../../app/stores/cart';
import type { Order } from '../../../app/types/domains/orders';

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
    subtotal: 25000,
    deliveryFee: 0,
    discount: 0,
    total: 25000,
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

const VALID = {
  customerName: 'Иван',
  customerPhone: '+79991234567',
  deliveryAddress: '',
  promoCode: '',
  paymentMethodId: '',
  note: '',
};

beforeEach(() => {
  apiCreate.mockReset();
  setActivePinia(createPinia());
});

describe('useCheckout — Idempotency-Key (P1-4)', () => {
  it('сбой первого submit → повтор с неизменной корзиной берёт тот же ключ', async () => {
    apiCreate.mockRejectedValueOnce(new Error('network'));
    apiCreate.mockResolvedValueOnce(makeOrder());
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit(VALID); // сетевой сбой
    await checkout.submit(VALID); // повтор

    expect(apiCreate).toHaveBeenCalledTimes(2);
    const firstKey = apiCreate.mock.calls[0]![3];
    const secondKey = apiCreate.mock.calls[1]![3];
    expect(typeof firstKey).toBe('string');
    expect(firstKey).toBe(secondKey);
  });

  it('после успеха следующий submit получает новый ключ', async () => {
    apiCreate.mockResolvedValue(makeOrder());
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit(VALID);
    await checkout.submit(VALID);

    const firstKey = apiCreate.mock.calls[0]![3];
    const secondKey = apiCreate.mock.calls[1]![3];
    expect(secondKey).not.toBe(firstKey);
  });

  it('после изменения состава корзины — новый ключ', async () => {
    apiCreate.mockResolvedValue(makeOrder());
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit(VALID);

    // Состав корзины изменился → новый ключ.
    cart.addItem({ productId: 'p2', name: 'Кола', basePrice: 5000 });
    await checkout.submit(VALID);

    const firstKey = apiCreate.mock.calls[0]![3];
    const secondKey = apiCreate.mock.calls[1]![3];
    expect(secondKey).not.toBe(firstKey);
  });
});