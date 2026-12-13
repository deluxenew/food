import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useOrders } from '../../../app/composables/domain/orders/useOrders';
import type { Order } from '../../../app/types/domains/orders';

const apiUpdateStatus = vi.fn();

vi.mock('../../../app/services/api/endpoints/orders', () => ({
  ordersApi: {
    updateStatus: (...args: unknown[]) => apiUpdateStatus(...args),
    list: vi.fn(async () => []),
    getById: vi.fn(),
    create: vi.fn(),
  },
}));

const SLUG = 'demo-shaurma';

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: 'b',
    tenantSlug: SLUG,
    number: 1002,
    channel: 'pickup',
    status: 'created',
    paymentStatus: 'pending',
    items: [],
    subtotal: 0,
    deliveryFee: 0,
    discount: 0,
    total: 0,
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
    version: 1,
    ...overrides,
  };
}

beforeEach(() => {
  apiUpdateStatus.mockReset();
  setActivePinia(createPinia());
});

describe('useOrders.updateStatus — проброс version (P1-3)', () => {
  it('version доезжает до store/endpoint', async () => {
    apiUpdateStatus.mockResolvedValueOnce(makeOrder({ status: 'cooking' }));

    const orders = useOrders(SLUG);
    await orders.updateStatus('b', 'cooking', 12);

    expect(apiUpdateStatus).toHaveBeenCalledWith(SLUG, 'b', 'cooking', 12);
  });

  it('без version — undefined (endpoint подтянет сам)', async () => {
    apiUpdateStatus.mockResolvedValueOnce(makeOrder({ status: 'cooking' }));

    const orders = useOrders(SLUG);
    await orders.updateStatus('b', 'cooking');

    expect(apiUpdateStatus).toHaveBeenCalledWith(SLUG, 'b', 'cooking', undefined);
  });
});