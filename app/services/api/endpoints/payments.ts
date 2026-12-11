/** Payments API: методы оплаты, платежи, тарифы и подписки. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { paymentRepository } from '../../mock/repositories/paymentRepository';
import type {
  Payment,
  PaymentMethod,
  SubscriptionPlan,
  SubscriptionPlanId,
  TenantSubscription,
} from '../../../types/domains/payments';

export const paymentsApi = {
  async listMethods(tenantSlug: string): Promise<PaymentMethod[]> {
    if (isMockMode()) return paymentRepository.listMethods(tenantSlug);
    return apiFetch<PaymentMethod[]>('/payments/methods', { tenantSlug });
  },

  async listPayments(tenantSlug: string): Promise<Payment[]> {
    if (isMockMode()) return paymentRepository.listPayments(tenantSlug);
    return apiFetch<Payment[]>('/payments', { tenantSlug });
  },

  /** Placeholder реального payment intent (backend появится позже). */
  async createPaymentIntent(tenantSlug: string, orderId: string): Promise<{ intentId: string; status: string }> {
    if (isMockMode()) return paymentRepository.createPaymentIntent(tenantSlug, orderId);
    return apiFetch<{ intentId: string; status: string }>('/payments/intent', {
      tenantSlug,
      method: 'POST',
      body: { orderId },
    });
  },

  async listPlans(): Promise<SubscriptionPlan[]> {
    if (isMockMode()) return paymentRepository.listPlans();
    return apiFetch<SubscriptionPlan[]>('/subscriptions/plans');
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    if (isMockMode()) return paymentRepository.listSubscriptions();
    return apiFetch<TenantSubscription[]>('/subscriptions');
  },

  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    if (isMockMode()) return paymentRepository.changePlan(tenantSlug, planId);
    return apiFetch<TenantSubscription>(`/subscriptions/${encodeURIComponent(tenantSlug)}/plan`, {
      method: 'PATCH',
      body: { planId },
    });
  },
};