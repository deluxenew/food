import { beforeEach, describe, expect, it, vi } from 'vitest';
import { paymentsApi } from '../../../app/services/api/endpoints/payments';

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
  MockApiError: class MockApiError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapPayment: vi.fn(),
  mapSubscriptionRow: (row: { id: string }) => ({ id: `mapped-${row.id}` }),
  mapInvoiceRow: (row: { id: string }) => ({ id: `inv-mapped-${row.id}` }),
  staticPaymentMethods: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/paymentRepository', () => ({
  paymentRepository: {
    listMethods: vi.fn(),
    listPayments: vi.fn(),
    createPaymentIntent: vi.fn(),
    listPlans: vi.fn(),
    listSubscriptions: vi.fn(),
    changePlan: vi.fn(),
    listInvoices: vi.fn(),
    renewSubscription: vi.fn(),
    changeSubscriptionStatus: vi.fn(),
  },
}));

vi.mock('../../../app/services/mock/repositories/platformRepository', () => ({
  platformRepository: {
    renewSubscription: vi.fn(),
    changeSubscriptionStatus: vi.fn(),
  },
}));

const SUBSCRIPTION_ROW = {
  id: 'uuid-sub-1',
  tenantId: 'uuid-tenant-1',
  tenantSlug: 'shop',
  tenantName: 'Магазин',
  plan: 'BUSINESS',
  amount: '2490.00',
  status: 'ACTIVE',
  currentPeriodEnd: '2027-01-01T00:00:00.000Z',
  nextBillingAt: '2027-01-01T00:00:00.000Z',
};

const INVOICE_ROW = {
  id: 'uuid-inv-1',
  tenantId: 'uuid-tenant-1',
  tenantSlug: 'shop',
  tenantName: 'Магазин',
  subscriptionId: 'uuid-sub-1',
  amount: '2490.00',
  status: 'PENDING',
  provider: 'mock',
  providerInvoiceId: 'mock-inv-1',
  paidAt: null,
  createdAt: '2026-12-19T10:00:00.000Z',
};

beforeEach(() => {
  apiFetch.mockReset();
});

describe('paymentsApi.listInvoices — real-ветка (F-SA5, B-SA2)', () => {
  it('отправляет GET /platform/invoices с фильтрами и маппит строки', async () => {
    apiFetch.mockResolvedValue([INVOICE_ROW]);

    const result = await paymentsApi.listInvoices({ tenantId: 'uuid-tenant-1', status: 'PENDING', page: 1, pageSize: 50 });

    expect(apiFetch).toHaveBeenCalledWith('/platform/invoices', {
      query: { tenantId: 'uuid-tenant-1', status: 'PENDING', page: 1, pageSize: 50 },
    });
    expect(result).toEqual([{ id: 'inv-mapped-uuid-inv-1' }]);
  });
});

describe('paymentsApi.renewSubscription — real-ветка (F-SA5, B-SA2)', () => {
  it('отправляет POST /platform/subscriptions/:id/renew', async () => {
    apiFetch.mockResolvedValue({ ...SUBSCRIPTION_ROW, status: 'ACTIVE' });

    const result = await paymentsApi.renewSubscription('uuid-sub-1');

    expect(apiFetch).toHaveBeenCalledWith('/platform/subscriptions/uuid-sub-1/renew', { method: 'POST' });
    expect(result).toEqual({ id: 'mapped-uuid-sub-1' });
  });
});

describe('paymentsApi.changeSubscriptionStatus — real-ветка (F-SA5, B-SA2)', () => {
  it('отправляет PATCH /platform/subscriptions/:id/status', async () => {
    apiFetch.mockResolvedValue({ ...SUBSCRIPTION_ROW, status: 'CANCELLED' });

    const result = await paymentsApi.changeSubscriptionStatus('uuid-sub-1', 'CANCELLED');

    expect(apiFetch).toHaveBeenCalledWith('/platform/subscriptions/uuid-sub-1/status', {
      method: 'PATCH',
      body: { status: 'CANCELLED' },
    });
    expect(result).toEqual({ id: 'mapped-uuid-sub-1' });
  });
});

describe('paymentsApi.changePlan — real-ветка (перечитывание подписки с id)', () => {
  it('PATCH /tenants/:id/plan + перечитывание строки из /platform/subscriptions', async () => {
    apiFetch
      .mockResolvedValueOnce([{ id: 'uuid-tenant-1', slug: 'shop', plan: 'BUSINESS' }])
      .mockResolvedValueOnce({ id: 'uuid-tenant-1', slug: 'shop', plan: 'PREMIUM' })
      .mockResolvedValueOnce([{ ...SUBSCRIPTION_ROW, plan: 'PREMIUM' }]);

    const result = await paymentsApi.changePlan('shop', 'PREMIUM');

    expect(apiFetch.mock.calls[0]).toEqual(['/platform/tenants', { query: { pageSize: 100 } }]);
    expect(apiFetch.mock.calls[1]).toEqual([
      '/platform/tenants/uuid-tenant-1/plan',
      { method: 'PATCH', body: { plan: 'PREMIUM' } },
    ]);
    expect(apiFetch.mock.calls[2]).toEqual(['/platform/subscriptions']);
    expect(result).toEqual({ id: 'mapped-uuid-sub-1' });
  });
});