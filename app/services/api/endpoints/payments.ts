/**
 * Payments API: методы оплаты (статика), платежи, тарифы и подписки.
 * Real: GET /payments; POST /payments {orderId, method} @Idempotent;
 * тарифы — статика из backend PLAN_PRICES; подписки — GET /platform/subscriptions.
 */

import { apiFetch } from '../http';
import { mapInvoiceRow, mapPayment, mapSubscriptionRow, staticPaymentMethods } from '../mappers';
import { readOrderToken } from './orders';
import { safeUUID } from '../../../utils/uuid';
import type {
  BackendInvoiceRow,
  BackendPaymentResponse,
  BackendSubscriptionRow,
  BackendTenantRow,
} from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { paymentRepository } from '../../mock/repositories/paymentRepository';
import { platformRepository } from '../../mock/repositories/platformRepository';
import type {
  Payment,
  PaymentMethod,
  PlatformInvoice,
  PlatformInvoiceQuery,
  SubscriptionPlan,
  SubscriptionPlanId,
  SubscriptionStatusUpdate,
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
    // S2: backend требует доказательство владения заказом — гость платит
    // только со своим customerAccessToken (?token=, сохранён при создании
    // заказа); персонал авторизуется JWT (access-токен уходит в заголовке).
    const token = readOrderToken(orderId);
    const row = await apiFetch<BackendPaymentResponse>('/payments', {
      tenantSlug,
      method: 'POST',
      body: { orderId, method: 'CARD' },
      headers: { 'Idempotency-Key': safeUUID() },
      ...(token ? { query: { token } } : {}),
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
    await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(tenant.id)}/plan`, {
      method: 'PATCH',
      body: { plan: planId },
    });
    // PATCH /tenants/:id/plan возвращает тенанта; строку подписки (с id) перечитываем
    // из /platform/subscriptions — backend смена тарифа отражается и в подписке.
    const subscriptions = await apiFetch<BackendSubscriptionRow[]>('/platform/subscriptions');
    const row = subscriptions.find((item) => item.tenantId === tenant.id);
    if (!row) throw new Error(`Подписка тенанта "${tenantSlug}" не найдена`);
    return mapSubscriptionRow(row);
  },

  /* --------------------- F-SA5: подписки/invoices (B-SA2) --------------------- */

  /** B-SA2: инвойсы платформы (фильтры tenantId/status + пагинация). */
  async listInvoices(query: PlatformInvoiceQuery = {}): Promise<PlatformInvoice[]> {
    if (isMockMode()) return paymentRepository.listInvoices(query);
    const rows = await apiFetch<BackendInvoiceRow[]>('/platform/invoices', {
      query: { tenantId: query.tenantId, status: query.status, page: query.page, pageSize: query.pageSize },
    });
    return rows.map((row) => mapInvoiceRow(row));
  },

  /** B-SA2: продление — период +30 дней от max(now, currentPeriodEnd), статус ACTIVE, PENDING-инвойс. */
  async renewSubscription(id: string): Promise<TenantSubscription> {
    // Mock через platformRepository: делегат paymentRepository + аудит subscription.renewed.
    if (isMockMode()) return platformRepository.renewSubscription(id);
    const row = await apiFetch<BackendSubscriptionRow>(`/platform/subscriptions/${encodeURIComponent(id)}/renew`, {
      method: 'POST',
    });
    return mapSubscriptionRow(row);
  },

  /** B-SA2: смена статуса (ACTIVE|PAST_DUE|CANCELLED); даты не трогает; CANCELLED ≠ отмена тенанта. */
  async changeSubscriptionStatus(id: string, status: SubscriptionStatusUpdate): Promise<TenantSubscription> {
    // Mock через platformRepository: делегат paymentRepository + аудит subscription.status_changed.
    if (isMockMode()) return platformRepository.changeSubscriptionStatus(id, status);
    const row = await apiFetch<BackendSubscriptionRow>(`/platform/subscriptions/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
    return mapSubscriptionRow(row);
  },
};