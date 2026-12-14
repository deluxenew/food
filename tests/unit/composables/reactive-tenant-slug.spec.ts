/**
 * N4: reactive tenantSlug — composable резолвит slug в момент вызова,
 * поэтому после смены тенанта запросы уходят в новый тенант, а не «залипают»
 * на старом значении.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { createPinia, setActivePinia } from 'pinia';
import { useOrders } from '../../../app/composables/domain/orders/useOrders';
import { useQueue } from '../../../app/composables/domain/queue/useQueue';
import { useDelivery } from '../../../app/composables/domain/delivery/useDelivery';
import { usePayments } from '../../../app/composables/domain/payments/usePayments';
import { useCategories } from '../../../app/composables/domain/menu/useCategories';
import { useDashboardMetrics } from '../../../app/composables/domain/analytics/useDashboardMetrics';

const ordersList = vi.fn(async () => []);
const ordersUpdateStatus = vi.fn(async () => null);
vi.mock('../../../app/services/api/endpoints/orders', () => ({
  ordersApi: {
    list: (...args: unknown[]) => ordersList(...args),
    getById: vi.fn(),
    create: vi.fn(),
    updateStatus: (...args: unknown[]) => ordersUpdateStatus(...args),
  },
}));

const queueList = vi.fn(async () => []);
vi.mock('../../../app/services/api/endpoints/queue', () => ({
  queueApi: {
    list: (...args: unknown[]) => queueList(...args),
    advance: vi.fn(),
    complete: vi.fn(),
    updateStatus: vi.fn(),
  },
}));

const deliveryCouriers = vi.fn(async () => []);
const deliveryActive = vi.fn(async () => []);
const deliveryAssign = vi.fn(async () => null);
vi.mock('../../../app/services/api/endpoints/delivery', () => ({
  deliveryApi: {
    listCouriers: (...args: unknown[]) => deliveryCouriers(...args),
    listActive: (...args: unknown[]) => deliveryActive(...args),
    assignCourier: (...args: unknown[]) => deliveryAssign(...args),
    updateAssignmentStatus: vi.fn(),
  },
}));

const paymentsMethods = vi.fn(async () => []);
const paymentsList = vi.fn(async () => []);
vi.mock('../../../app/services/api/endpoints/payments', () => ({
  paymentsApi: {
    listMethods: (...args: unknown[]) => paymentsMethods(...args),
    listPayments: (...args: unknown[]) => paymentsList(...args),
    listPlans: vi.fn(),
    listSubscriptions: vi.fn(),
    createPaymentIntent: vi.fn(),
    changePlan: vi.fn(),
  },
}));

const menuCategories = vi.fn(async () => []);
vi.mock('../../../app/services/api/endpoints/menu', () => ({
  menuApi: {
    getCategories: (...args: unknown[]) => menuCategories(...args),
    getProducts: vi.fn(async () => []),
    getModifierGroups: vi.fn(),
    getProductWithModifiers: vi.fn(),
    toggleStopList: vi.fn(),
  },
}));

const analyticsDashboard = vi.fn(async () => null);
vi.mock('../../../app/services/api/endpoints/analytics', () => ({
  analyticsApi: {
    dashboard: (...args: unknown[]) => analyticsDashboard(...args),
    revenue: vi.fn(async () => []),
    topProducts: vi.fn(async () => []),
    adFunnel: vi.fn(async () => []),
    platformDashboard: vi.fn(),
  },
}));

const SLUG_A = 'tenant-a';
const SLUG_B = 'tenant-b';

beforeEach(() => {
  ordersList.mockClear();
  ordersUpdateStatus.mockClear();
  queueList.mockClear();
  deliveryCouriers.mockClear();
  deliveryActive.mockClear();
  deliveryAssign.mockClear();
  paymentsMethods.mockClear();
  paymentsList.mockClear();
  menuCategories.mockClear();
  analyticsDashboard.mockClear();
  setActivePinia(createPinia());
});

describe('reactive tenantSlug (N4)', () => {
  it('useOrders: slug резолвится в момент вызова — после смены уходит в новый тенант', async () => {
    const slug = ref(SLUG_A);
    const { load, updateStatus } = useOrders(slug);

    await load();
    expect(ordersList).toHaveBeenLastCalledWith(SLUG_A, undefined);

    slug.value = SLUG_B;
    await load();
    expect(ordersList).toHaveBeenLastCalledWith(SLUG_B, undefined);

    await updateStatus('order-1', 'accepted', 1);
    expect(ordersUpdateStatus).toHaveBeenLastCalledWith(SLUG_B, 'order-1', 'accepted', 1);
  });

  it('useQueue: load использует текущий slug', async () => {
    const slug = ref(SLUG_A);
    const { load } = useQueue(slug);

    await load();
    expect(queueList).toHaveBeenLastCalledWith(SLUG_A, undefined);

    slug.value = SLUG_B;
    await load();
    expect(queueList).toHaveBeenLastCalledWith(SLUG_B, undefined);
  });

  it('useDelivery: load и assign используют текущий slug', async () => {
    const slug = ref(SLUG_A);
    const { load, assign } = useDelivery(slug);

    await load();
    expect(deliveryCouriers).toHaveBeenLastCalledWith(SLUG_A);
    expect(deliveryActive).toHaveBeenLastCalledWith(SLUG_A);

    slug.value = SLUG_B;
    await load();
    expect(deliveryCouriers).toHaveBeenLastCalledWith(SLUG_B);
    expect(deliveryActive).toHaveBeenLastCalledWith(SLUG_B);

    await assign('order-1', 'courier-1');
    expect(deliveryAssign).toHaveBeenLastCalledWith(SLUG_B, 'order-1', 'courier-1');
  });

  it('usePayments: load использует текущий slug', async () => {
    const slug = ref(SLUG_A);
    const { load } = usePayments(slug);

    await load();
    expect(paymentsMethods).toHaveBeenLastCalledWith(SLUG_A);
    expect(paymentsList).toHaveBeenLastCalledWith(SLUG_A);

    slug.value = SLUG_B;
    await load();
    expect(paymentsMethods).toHaveBeenLastCalledWith(SLUG_B);
    expect(paymentsList).toHaveBeenLastCalledWith(SLUG_B);
  });

  it('useCategories: load использует текущий slug', async () => {
    const slug = ref(SLUG_A);
    const { load } = useCategories(slug);

    await load();
    expect(menuCategories).toHaveBeenLastCalledWith(SLUG_A);

    slug.value = SLUG_B;
    await load();
    expect(menuCategories).toHaveBeenLastCalledWith(SLUG_B);
  });

  it('useDashboardMetrics: load использует текущий slug', async () => {
    const slug = ref(SLUG_A);
    const { load } = useDashboardMetrics(slug);

    await load();
    expect(analyticsDashboard).toHaveBeenLastCalledWith(SLUG_A);

    slug.value = SLUG_B;
    await load();
    expect(analyticsDashboard).toHaveBeenLastCalledWith(SLUG_B);
  });
});
