/**
 * N4: reset() доменных сторов при смене тенанта.
 * Tenant-scoped состояние очищается; платформенное (тарифы/подписки,
 * platformMetrics) сохраняется.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useOrdersStore } from '../../../app/stores/domain/orders';
import { useQueueStore } from '../../../app/stores/domain/queue';
import { useDeliveryStore } from '../../../app/stores/domain/delivery';
import { usePaymentsStore } from '../../../app/stores/domain/payments';
import { useNotificationsStore } from '../../../app/stores/domain/notifications';
import { useAnalyticsStore } from '../../../app/stores/domain/analytics';
import type { Order } from '../../../app/types/domains/orders';
import type { QueueItem } from '../../../app/types/domains/queue';
import type { Courier, DeliveryAssignment } from '../../../app/types/domains/delivery';
import type {
  Payment,
  PaymentMethod,
  SubscriptionPlan,
  TenantSubscription,
} from '../../../app/types/domains/payments';
import type { AppNotification } from '../../../app/types/domains/notifications';
import type {
  AdFunnelStage,
  DashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../../app/types/domains/analytics';

const SLUG = 'demo-shaurma';
const OTHER_SLUG = 'costroma-grill';
const TS = '2026-12-13T10:00:00.000Z';

function fakeOrder(): Order {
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
    createdAt: TS,
    updatedAt: TS,
    version: 1,
  };
}

function fakeQueueItem(): QueueItem {
  return {
    id: 'queue-1',
    tenantSlug: SLUG,
    orderId: 'order-1',
    orderNumber: 1001,
    station: 'grill',
    status: 'waiting',
    customerName: null,
    itemsSummary: 'Шаурма ×1',
    note: null,
    placedAt: TS,
    readyAt: null,
  };
}

function fakeCourier(): Courier {
  return {
    id: 'courier-1',
    tenantSlug: SLUG,
    name: 'Курьер',
    phone: null,
    status: 'free',
    activeOrders: 0,
    rating: 5,
    approval: 'approved',
    transportType: 'foot',
    workReady: false,
    workZone: null,
    zoneUpdatedAt: null,
    blockedReason: null,
    approvedAt: TS,
  };
}

function fakeAssignment(): DeliveryAssignment {
  return {
    id: 'assign-1',
    orderId: 'order-1',
    orderNumber: 1001,
    courierId: 'courier-1',
    courierName: 'Курьер',
    address: 'ул. Ленина, 1',
    status: 'assigned',
    etaMinutes: 30,
    updatedAt: TS,
  };
}

function fakePaymentMethod(): PaymentMethod {
  return {
    id: 'method-1',
    tenantSlug: SLUG,
    type: 'card_online',
    label: 'Картой онлайн',
    isOnline: true,
    isActive: true,
  };
}

function fakePayment(): Payment {
  return {
    id: 'payment-1',
    tenantSlug: SLUG,
    orderId: 'order-1',
    methodId: 'method-1',
    amount: 25000,
    status: 'succeeded',
    createdAt: TS,
  };
}

function fakePlan(): SubscriptionPlan {
  return {
    id: 'BASIC',
    name: 'Базовый',
    pricePerMonth: 99000,
    currency: 'RUB',
    features: [],
    maxStaffAccounts: 5,
    maxProducts: 50,
  };
}

function fakeSubscription(): TenantSubscription {
  return {
    id: 'sub-1',
    tenantSlug: OTHER_SLUG,
    planId: 'BASIC',
    status: 'active',
    renewsAt: TS,
  };
}

function fakeNotification(): AppNotification {
  return {
    id: 'notif-1',
    tenantSlug: SLUG,
    title: 'Заказ принят',
    body: 'Заказ #1001 принят',
    type: 'order',
    read: false,
    createdAt: TS,
  };
}

function fakeMetrics(): DashboardMetrics {
  return {
    revenue30d: 100000,
    orders30d: 40,
    avgOrderValue: 2500,
    revenueDelta: 5,
    ordersDelta: 3,
  };
}

function fakeRevenuePoint(): RevenuePoint {
  return { date: TS, revenue: 25000, orders: 10 };
}

function fakeTopProduct(): TopProduct {
  return { productId: 'p1', name: 'Шаурма', quantitySold: 20, revenue: 50000 };
}

function fakeFunnel(): AdFunnelStage[] {
  return [{ stage: 'impressions', value: 100 }];
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('orders store reset (N4)', () => {
  it('reset очищает заказы, current, фильтр и статусы загрузки', () => {
    const store = useOrdersStore();
    store.orders = [fakeOrder()];
    store.current = fakeOrder();
    store.setStatusFilter('created');
    store.loading = true;
    store.error = 'ORDER_LOAD_FAILED';

    store.reset();

    expect(store.orders).toEqual([]);
    expect(store.current).toBeNull();
    expect(store.statusFilter).toBeNull();
    expect(store.loading).toBe(false);
    expect(store.error).toBeNull();
  });
});

describe('queue store reset (N4)', () => {
  it('reset очищает очередь и станцию', () => {
    const store = useQueueStore();
    store.items = [fakeQueueItem()];
    store.setStation('grill');
    store.loading = true;
    store.error = 'QUEUE_LOAD_FAILED';

    store.reset();

    expect(store.items).toEqual([]);
    expect(store.station).toBeNull();
    expect(store.loading).toBe(false);
    expect(store.error).toBeNull();
  });
});

describe('delivery store reset (N4)', () => {
  it('reset очищает курьеров и назначения', () => {
    const store = useDeliveryStore();
    store.couriers = [fakeCourier()];
    store.active = [fakeAssignment()];
    store.loading = true;
    store.error = 'DELIVERY_LOAD_FAILED';

    store.reset();

    expect(store.couriers).toEqual([]);
    expect(store.active).toEqual([]);
    expect(store.loading).toBe(false);
    expect(store.error).toBeNull();
  });
});

describe('payments store reset (N4)', () => {
  it('reset очищает методы и платежи, но сохраняет тарифы и подписки', () => {
    const store = usePaymentsStore();
    store.methods = [fakePaymentMethod()];
    store.payments = [fakePayment()];
    store.plans = [fakePlan()];
    store.subscriptions = [fakeSubscription()];
    store.loading = true;
    store.error = 'PAYMENTS_FAILED';

    store.reset();

    expect(store.methods).toEqual([]);
    expect(store.payments).toEqual([]);
    expect(store.loading).toBe(false);
    expect(store.error).toBeNull();
    // Платформенные данные не зависят от тенанта — остаются.
    expect(store.plans).toHaveLength(1);
    expect(store.subscriptions).toHaveLength(1);
  });
});

describe('notifications store reset (N4)', () => {
  it('reset очищает уведомления и счётчик непрочитанных', () => {
    const store = useNotificationsStore();
    store.items = [fakeNotification(), { ...fakeNotification(), id: 'notif-2', read: true }];
    store.loading = true;

    expect(store.unreadCount).toBe(1);

    store.reset();

    expect(store.items).toEqual([]);
    expect(store.loading).toBe(false);
    expect(store.unreadCount).toBe(0);
  });
});

describe('analytics store reset (N4)', () => {
  it('reset очищает метрики тенанта, но сохраняет platformMetrics', () => {
    const store = useAnalyticsStore();
    store.metrics = fakeMetrics();
    store.revenue = [fakeRevenuePoint()];
    store.topProducts = [fakeTopProduct()];
    store.funnel = fakeFunnel();
    store.platformMetrics = { ...fakeMetrics(), mrr: 500000, churnRate: 2, activeTenants: 10 };
    store.loading = true;

    store.reset();

    expect(store.metrics).toBeNull();
    expect(store.revenue).toEqual([]);
    expect(store.topProducts).toEqual([]);
    expect(store.funnel).toEqual([]);
    expect(store.loading).toBe(false);
    // Платформенная метрика не tenant-scoped — остаётся.
    expect(store.platformMetrics?.activeTenants).toBe(10);
  });
});
