/** Mock-репозиторий платежей: методы, платежи, подписки, тарифы. */

import type {
  Payment,
  PaymentMethod,
  SubscriptionPlan,
  SubscriptionPlanId,
  TenantSubscription,
} from '../../../types/domains/payments';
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

const plans: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    pricePerMonth: 19_900,
    currency: 'RUB',
    features: ['1 точка', 'Меню до 50 товаров', 'Базовая аналитика', 'Email-поддержка'],
    maxStaffAccounts: 3,
    maxProducts: 50,
  },
  {
    id: 'growth',
    name: 'Growth',
    pricePerMonth: 49_900,
    currency: 'RUB',
    features: ['До 3 точек', 'Меню без ограничений', 'Очередь кухни и доставка', 'Рекламные кампании', 'Приоритетная поддержка'],
    maxStaffAccounts: 10,
    maxProducts: 500,
  },
  {
    id: 'pro',
    name: 'Pro',
    pricePerMonth: 99_900,
    currency: 'RUB',
    features: ['Без ограничений', 'API-доступ', 'Продвинутая аналитика', 'My Home 3D', 'Персональный менеджер'],
    maxStaffAccounts: 50,
    maxProducts: 5000,
  },
];

const subscriptions: TenantSubscription[] = [
  { tenantSlug: 'demo-shaurma', planId: 'growth', status: 'active', renewsAt: new Date(Date.now() + 15 * 86_400_000).toISOString() },
  { tenantSlug: 'costroma-grill', planId: 'starter', status: 'past_due', renewsAt: new Date(Date.now() + 3 * 86_400_000).toISOString() },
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