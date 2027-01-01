import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useOrdersStore } from '../../../app/stores/domain/orders';
import { useOrderStatus, canRateOrder, canReviewOrder, isQueueDoneStatus, isReadyStatus, normalizeOrderStatus } from '../../../app/composables/domain/orders/useOrderStatus';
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

describe('normalizeOrderStatus / isQueueDoneStatus (N10): оба регистра', () => {
  it('lowercase (фронтовый формат) нормализуется', () => {
    expect(normalizeOrderStatus('ready')).toBe('ready');
    expect(normalizeOrderStatus('completed')).toBe('completed');
    expect(normalizeOrderStatus('cancelled')).toBe('cancelled');
    expect(normalizeOrderStatus('cooking')).toBe('cooking');
  });

  it('UPPERCASE (backend order:status_changed.to) нормализуется', () => {
    expect(normalizeOrderStatus('READY')).toBe('ready');
    expect(normalizeOrderStatus('COMPLETED')).toBe('completed');
    expect(normalizeOrderStatus('CANCELLED')).toBe('cancelled');
    expect(normalizeOrderStatus('CONFIRMED')).toBe('accepted');
  });

  it('неизвестный статус / null → null', () => {
    expect(normalizeOrderStatus('DELIVERED')).toBeNull();
    expect(normalizeOrderStatus('SERVED')).toBeNull();
    expect(normalizeOrderStatus('whatever')).toBeNull();
    expect(normalizeOrderStatus(null)).toBeNull();
  });

  it('isQueueDoneStatus: терминальные в ОБА регистра, остальное — нет', () => {
    expect(isQueueDoneStatus('ready')).toBe(true);
    expect(isQueueDoneStatus('READY')).toBe(true);
    expect(isQueueDoneStatus('completed')).toBe(true);
    expect(isQueueDoneStatus('CANCELLED')).toBe(true);
    expect(isQueueDoneStatus('cooking')).toBe(false);
    expect(isQueueDoneStatus('COOKING')).toBe(false);
    expect(isQueueDoneStatus('CONFIRMED')).toBe(false);
    expect(isQueueDoneStatus(null)).toBe(false);
  });

  it('isReadyStatus: оба регистра, DELIVERED/SERVED не в контракте', () => {
    expect(isReadyStatus('READY')).toBe(true);
    expect(isReadyStatus('ready')).toBe(true);
    expect(isReadyStatus('completed')).toBe(false);
    expect(isReadyStatus(null)).toBe(false);
  });
});

describe('canRateOrder (F6): оценка только после завершения доставки', () => {
  it('доставка + completed → оценка доступна', () => {
    expect(canRateOrder(makeOrder({ channel: 'delivery', status: 'completed' }))).toBe(true);
  });

  it('доставка + delivering → НЕ доступна (раньше показывалась — дефект F6)', () => {
    expect(canRateOrder(makeOrder({ channel: 'delivery', status: 'delivering' }))).toBe(false);
  });

  it('самовывоз + completed → не доступна (оценка только за доставку)', () => {
    expect(canRateOrder(makeOrder({ channel: 'pickup', status: 'completed' }))).toBe(false);
  });

  it('null/undefined → не доступна', () => {
    expect(canRateOrder(null)).toBe(false);
    expect(canRateOrder(undefined)).toBe(false);
  });
});

describe('canReviewOrder: отзыв любого завершённого заказа (POST /tenant/reviews)', () => {
  it('completed любого канала → отзыв доступен', () => {
    expect(canReviewOrder(makeOrder({ channel: 'delivery', status: 'completed' }))).toBe(true);
    expect(canReviewOrder(makeOrder({ channel: 'pickup', status: 'completed' }))).toBe(true);
  });

  it('не завершён / null → не доступен', () => {
    expect(canReviewOrder(makeOrder({ channel: 'delivery', status: 'delivering' }))).toBe(false);
    expect(canReviewOrder(makeOrder({ channel: 'pickup', status: 'created' }))).toBe(false);
    expect(canReviewOrder(null)).toBe(false);
    expect(canReviewOrder(undefined)).toBe(false);
  });
});