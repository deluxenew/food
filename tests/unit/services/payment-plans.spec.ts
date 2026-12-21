import { describe, expect, it, vi } from 'vitest';
import { paymentsApi } from '../../../app/services/api/endpoints/payments';
import { paymentRepository } from '../../../app/services/mock/repositories/paymentRepository';

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: vi.fn(),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  // real-ветка listPlans — статика без apiFetch; mock-репозиторий латентность пропускает.
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
  MockApiError: class MockApiError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapPayment: vi.fn(),
  mapSubscriptionRow: vi.fn(),
  staticPaymentMethods: vi.fn(),
}));

/** Цены backend PLAN_PRICES (tenants.service.ts): FREE 0, BASIC 99_000, BUSINESS 249_000, PREMIUM 499_000. */
const BACKEND_PLAN_PRICES: Array<[string, number]> = [
  ['FREE', 0],
  ['BASIC', 99_000],
  ['BUSINESS', 249_000],
  ['PREMIUM', 499_000],
];

describe('тарифы — единый enum backend (F-SA3)', () => {
  it('mock listPlans: 4 плана FREE/BASIC/BUSINESS/PREMIUM с ценами PLAN_PRICES', async () => {
    const plans = await paymentRepository.listPlans();
    expect(plans.map((plan) => [plan.id, plan.pricePerMonth])).toEqual(BACKEND_PLAN_PRICES);
  });

  it('mock changePlan принимает backend-enum', async () => {
    const subscription = await paymentRepository.changePlan('demo-shaurma', 'PREMIUM');
    expect(subscription.planId).toBe('PREMIUM');
    expect(subscription.status).toBe('active');
  });

  it('real-ветка listPlans: каталог паритет mock (id + цены)', async () => {
    const plans = await paymentsApi.listPlans();
    expect(plans.map((plan) => [plan.id, plan.pricePerMonth])).toEqual(BACKEND_PLAN_PRICES);
  });
});