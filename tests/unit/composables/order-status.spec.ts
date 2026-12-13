import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useOrdersStore } from '../../../app/stores/domain/orders';
import { useOrderStatus } from '../../../app/composables/domain/orders/useOrderStatus';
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
    id: 'a',
    tenantSlug: SLUG,
    number: 1001,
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

describe('useOrderStatus — поиск строго по id (P1-2)', () => {
  it('current чужой, advance(B) использует статус и version заказа B', async () => {
    const store = useOrdersStore();
    store.current = makeOrder({ id: 'a', status: 'created', version: 99 });
    store.orders = [makeOrder({ id: 'b', status: 'accepted', version: 7 })];

    const orderB = makeOrder({ id: 'b', status: 'cooking', version: 8 });
    apiUpdateStatus.mockResolvedValueOnce(orderB);

    const { advance } = useOrderStatus(SLUG);
    await advance('b');

    expect(apiUpdateStatus).toHaveBeenCalledTimes(1);
    expect(apiUpdateStatus.mock.calls[0]).toEqual([SLUG, 'b', 'cooking', 7]);
  });

  it('advance неизвестного id — no-op, store не тронут', async () => {
    const store = useOrdersStore();
    store.current = makeOrder({ id: 'a', status: 'created', version: 99 });
    store.orders = [makeOrder({ id: 'b', status: 'accepted', version: 7 })];

    const { advance } = useOrderStatus(SLUG);
    await advance('nope');

    expect(apiUpdateStatus).not.toHaveBeenCalled();
  });

  it('cancel неизвестного id — no-op', async () => {
    const store = useOrdersStore();
    store.current = makeOrder({ id: 'a' });
    store.orders = [];

    const { cancel } = useOrderStatus(SLUG);
    await cancel('nope');

    expect(apiUpdateStatus).not.toHaveBeenCalled();
  });

  it('current совпадает по id — берётся current', async () => {
    const store = useOrdersStore();
    store.current = makeOrder({ id: 'a', status: 'created', version: 3 });
    store.orders = [];

    apiUpdateStatus.mockResolvedValueOnce(makeOrder({ id: 'a', status: 'accepted', version: 4 }));

    const { advance } = useOrderStatus(SLUG);
    await advance('a');

    expect(apiUpdateStatus).toHaveBeenCalledWith(SLUG, 'a', 'accepted', 3);
  });
});