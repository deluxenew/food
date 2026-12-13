/**
 * Payments API: методы оплаты (статика), платежи, тарифы и подписки.
 * Real: GET /payments; POST /payments {orderId, method} @Idempotent;
 * тарифы — статика из backend PLAN_PRICES; подписки — GET /platform/subscriptions.
 */

import { apiFetch } from '../http';
import { mapPayment, mapSubscriptionRow, staticPaymentMethods } from '../mappers';
import { safeUUID } from '../../../utils/uuid';
import type { BackendPaymentResponse, BackendSubscriptionRow, BackendTenantRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { paymentRepository } from '../../mock/repositories/paymentRepository';
import type {
  Payment,
  PaymentMethod,
  SubscriptionPlan,
  SubscriptionPlanId,
  TenantSubscription,
} from '../../../types/domains/payments';

/** Тарифы backend (копейки) — зеркало PLAN_PRICES бэкенда. */
const PLAN_PRICES: Record<string, { name: string; priceKopecks: number; staff: number; products: number; features: string[] }> = {
  FREE: { name: 'Free', priceKopecks: 0, staff: 1, products: 20, features: ['Базовое меню', 'Самовывоз'] },
  BASIC: { name: 'Basic', priceKopecks: 99_000, staff: 3, products: 60, features: ['Кухонная очередь', 'Аналитика'] },
  BUSINESS: { name: 'Business', priceKopecks: 249_000, staff: 10, products: 200, features: ['Доставка', 'Реклама', 'Кухонная очередь'] },
  PREMIUM: { name: 'Premium', priceKopecks: 499_000, staff: 50, products: 1000, features: ['Расширенная аналитика', 'Приоритетная поддержка'] },
};

function planFeatures(id: string): string[] {
  return PLAN_PRICES[id]?.features ?? [];
}

export const paymentsApi = {
  async listMethods(tenantSlug: string): Promise<PaymentMethod[]> {
    if (isMockMode()) return paymentRepository.listMethods(tenantSlug);
    return staticPaymentMethods(tenantSlug);
  },

  async listPayments(tenantSlug: string): Promise<Payment[]> {
    if (isMockMode()) return paymentRepository.listPayments(tenantSlug);
    const rows = await apiFetch<BackendPaymentResponse[]>('/payments', { tenantSlug });
    return rows.map((row) => mapPayment(row, tenantSlug));
  },

  async createPaymentIntent(tenantSlug: string, orderId: string): Promise<{ intentId: string; status: string }> {
    if (isMockMode()) return paymentRepository.createPaymentIntent(tenantSlug, orderId);
    const row = await apiFetch<BackendPaymentResponse>('/payments', {
      tenantSlug,
      method: 'POST',
      body: { orderId, method: 'CARD' },
      headers: { 'Idempotency-Key': safeUUID() },
    });
    return {
      intentId: row.providerPaymentId ?? row.id,
      status: row.status.toLowerCase(),
    };
  },

  async listPlans(): Promise<SubscriptionPlan[]> {
    if (isMockMode()) return paymentRepository.listPlans();
    return Object.entries(PLAN_PRICES).map(([id, plan]) => ({
      id: id as SubscriptionPlanId,
      name: plan.name,
      pricePerMonth: plan.priceKopecks,
      currency: 'RUB',
      features: planFeatures(id),
      maxStaffAccounts: plan.staff,
      maxProducts: plan.products,
    }));
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    if (isMockMode()) return paymentRepository.listSubscriptions();
    const rows = await apiFetch<BackendSubscriptionRow[]>('/platform/subscriptions');
    return rows.map((row) => mapSubscriptionRow(row));
  },

  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    if (isMockMode()) return paymentRepository.changePlan(tenantSlug, planId);
    const rows = await apiFetch<BackendTenantRow[]>('/platform/tenants', { query: { pageSize: 100 } });
    const tenant = rows.find((row) => row.slug === tenantSlug);
    if (!tenant) throw new Error(`Тенант "${tenantSlug}" не найден`);
    const updated = await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(tenant.id)}/plan`, {
      method: 'PATCH',
      body: { plan: planId },
    });
    return {
      tenantSlug: updated.slug,
      planId: updated.plan as SubscriptionPlanId,
      status: 'active',
      renewsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };
  },
};