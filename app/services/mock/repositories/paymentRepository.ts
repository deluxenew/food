/** Mock-репозиторий платежей: методы, платежи, подписки, тарифы. */

import type {
  Payment,
  PaymentMethod,
  SubscriptionPlan,
  SubscriptionPlanId,
  TenantSubscription,
} from '../../../types/domains/payments';
import { findTenantBySlug } from '../data/tenants';
import { simulateLatency } from '../mockMode';

const paymentMethods: PaymentMethod[] = [
  { id: 'pm-1', tenantSlug: 'demo-shaurma', type: 'cash', label: 'Наличные при получении', isOnline: false, isActive: true },
  { id: 'pm-2', tenantSlug: 'demo-shaurma', type: 'card_pickup', label: 'Картой при получении', isOnline: false, isActive: true },
  { id: 'pm-3', tenantSlug: 'demo-shaurma', type: 'card_online', label: 'Онлайн-картой', isOnline: true, isActive: true },
  { id: 'pm-4', tenantSlug: 'costroma-grill', type: 'cash', label: 'Наличные', isOnline: false, isActive: true },
  { id: 'pm-5', tenantSlug: 'costroma-grill', type: 'online', label: 'Онлайн', isOnline: true, isActive: true },
];

const payments: Payment[] = [
  { id: 'pay-1', tenantSlug: 'demo-shaurma', orderId: 'ord-2', methodId: 'pm-3', amount: 68400, status: 'succeeded', createdAt: new Date().toISOString() },
  { id: 'pay-2', tenantSlug: 'demo-shaurma', orderId: 'ord-4', methodId: 'pm-3', amount: 51000, status: 'succeeded', createdAt: new Date().toISOString() },
  { id: 'pay-3', tenantSlug: 'demo-shaurma', orderId: 'ord-6', methodId: 'pm-1', amount: 24000, status: 'refunded', createdAt: new Date().toISOString() },
  { id: 'pay-4', tenantSlug: 'demo-shaurma', orderId: 'ord-1', methodId: 'pm-1', amount: 47000, status: 'pending', createdAt: new Date().toISOString() },
];

/**
 * Тарифы mock (F-SA3) — паритет backend `PLAN_PRICES` и статики
 * `endpoints/payments.ts`: цены в копейках (FREE 0, BASIC 99_000,
 * BUSINESS 249_000, PREMIUM 499_000).
 */
const plans: SubscriptionPlan[] = [
  {
    id: 'FREE',
    name: 'Free',
    pricePerMonth: 0,
    currency: 'RUB',
    features: ['Базовое меню', 'Самовывоз'],
    maxStaffAccounts: 1,
    maxProducts: 20,
  },
  {
    id: 'BASIC',
    name: 'Basic',
    pricePerMonth: 99_000,
    currency: 'RUB',
    features: ['Кухонная очередь', 'Аналитика'],
    maxStaffAccounts: 3,
    maxProducts: 60,
  },
  {
    id: 'BUSINESS',
    name: 'Business',
    pricePerMonth: 249_000,
    currency: 'RUB',
    features: ['Доставка', 'Реклама', 'Кухонная очередь'],
    maxStaffAccounts: 10,
    maxProducts: 200,
  },
  {
    id: 'PREMIUM',
    name: 'Premium',
    pricePerMonth: 499_000,
    currency: 'RUB',
    features: ['Расширенная аналитика', 'Приоритетная поддержка'],
    maxStaffAccounts: 50,
    maxProducts: 1000,
  },
];

const subscriptions: TenantSubscription[] = [
  { tenantSlug: 'demo-shaurma', planId: 'BUSINESS', status: 'active', renewsAt: new Date(Date.now() + 15 * 86_400_000).toISOString() },
  { tenantSlug: 'costroma-grill', planId: 'BASIC', status: 'past_due', renewsAt: new Date(Date.now() + 3 * 86_400_000).toISOString() },
];

export const paymentRepository = {
  async listMethods(tenantSlug: string): Promise<PaymentMethod[]> {
    await simulateLatency(50);
    return paymentMethods.filter((method) => method.tenantSlug === tenantSlug && method.isActive);
  },

  async listPayments(tenantSlug: string): Promise<Payment[]> {
    await simulateLatency(60);
    return payments.filter((payment) => payment.tenantSlug === tenantSlug);
  },

  /** Placeholder: реальный backend вернёт payment intent / ссылку на страницу оплаты. */
  async createPaymentIntent(tenantSlug: string, orderId: string): Promise<{ intentId: string; status: 'requires_confirmation' }> {
    await simulateLatency();
    return { intentId: `pi-${tenantSlug}-${orderId}`, status: 'requires_confirmation' };
  },

  async listPlans(): Promise<SubscriptionPlan[]> {
    await simulateLatency(50);
    return [...plans];
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    await simulateLatency(50);
    return [...subscriptions];
  },

  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    await simulateLatency();
    // Backend-паритет (tenants.changePlan): тариф пишется и в tenants.plan,
    // и в subscriptions — иначе карточка тенанта показывает старый тариф.
    const tenant = findTenantBySlug(tenantSlug);
    if (tenant) tenant.planId = planId;
    const subscription = subscriptions.find((item) => item.tenantSlug === tenantSlug);
    if (subscription) {
      subscription.planId = planId;
      subscription.status = 'active';
      return { ...subscription };
    }
    const created: TenantSubscription = {
      tenantSlug,
      planId,
      status: 'active',
      renewsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };
    subscriptions.push(created);
    return created;
  },
};