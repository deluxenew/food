import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useCheckout, type CheckoutFormValues } from '../../../app/composables/domain/orders/useCheckout';
import { useCartStore } from '../../../app/stores/cart';
import { useTableStore } from '../../../app/stores/table';
import type { CheckoutRequest, Order } from '../../../app/types/domains/orders';

/**
 * Checkout: слот предзаказа (scheduledAt), координаты геоподсказки
 * (deliveryLat/Lon — только канал delivery) и QR-контекст стола
 * (tableId/tableLabel из store) доезжают до CheckoutRequest.
 */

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

const BASE: CheckoutFormValues = {
  customerName: 'Иван',
  customerPhone: '+79991234567',
  deliveryAddress: '',
  promoCode: '',
  paymentMethodId: '',
  note: '',
};

beforeEach(() => {
  setActivePinia(createPinia());
  apiCreate.mockReset();
  apiCreate.mockResolvedValue(makeOrder());
});

describe('useCheckout — слот предзаказа', () => {
  it('scheduledAt доезжает до запроса', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    const result = await checkout.submit({
      ...BASE,
      scheduledAt: '2026-12-13T11:30:00.000Z',
    });

    expect(result.order).not.toBeNull();
    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.scheduledAt).toBe('2026-12-13T11:30:00.000Z');
  });

  it('asap (null) — scheduledAt отсутствует', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit({ ...BASE, scheduledAt: null });

    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.scheduledAt).toBeUndefined();
  });
});

describe('useCheckout — координаты геоподсказки', () => {
  it('delivery: координаты адреса доезжают до запроса', async () => {
    const cart = useCartStore();
    cart.setChannel('delivery');
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit({
      ...BASE,
      deliveryAddress: 'Москва, Тверская, 1',
      deliveryLat: 55.7645,
      deliveryLon: 37.6102,
    });

    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.deliveryLat).toBe(55.7645);
    expect(request.deliveryLon).toBe(37.6102);
  });

  it('pickup: координаты не передаются (адреса нет)', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit({ ...BASE, deliveryLat: 55.76, deliveryLon: 37.61 });

    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.deliveryLat).toBeUndefined();
    expect(request.deliveryLon).toBeUndefined();
    expect(request.deliveryAddress).toBeUndefined();
  });
});

describe('useCheckout — QR-стол', () => {
  it('разрешённый стол: tableId/tableLabel доезжают до запроса', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });
    const table = useTableStore();
    table.context = { tableId: 'tbl-1', label: 'Стол 7' };
    table.tenantSlug = SLUG;

    const checkout = useCheckout(SLUG);
    await checkout.submit({ ...BASE });

    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.tableId).toBe('tbl-1');
    expect(request.tableLabel).toBe('Стол 7');
  });

  it('без QR-контекста поля стола отсутствуют', async () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 10_000 });

    const checkout = useCheckout(SLUG);
    await checkout.submit({ ...BASE });

    const request = apiCreate.mock.calls[0]![2] as CheckoutRequest;
    expect(request.tableId).toBeUndefined();
    expect(request.tableLabel).toBeUndefined();
  });
});