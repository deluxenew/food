/** Подписки, тарифы и инвойсы (platform billing, B-SA2). */

import { usePaymentsStore } from '../../../stores/domain/payments';
import type {
  PlatformInvoiceQuery,
  SubscriptionPlanId,
  SubscriptionStatusUpdate,
} from '../../../types/domains/payments';

export function useSubscription() {
  const store = usePaymentsStore();

  async function load(): Promise<void> {
    await Promise.all([store.loadPlans(), store.loadSubscriptions()]);
  }

  async function loadInvoices(query: PlatformInvoiceQuery = {}): Promise<void> {
    await store.loadInvoices(query);
  }

  async function changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<void> {
    await store.changePlan(tenantSlug, planId);
  }

  /** F-SA5: продление подписки (+30 дней, PENDING-инвойс); null при ошибке. */
  async function renew(id: string) {
    return store.renewSubscription(id);
  }

  /** F-SA5: смена статуса подписки (ACTIVE|PAST_DUE|CANCELLED); null при ошибке. */
  async function setStatus(id: string, status: SubscriptionStatusUpdate) {
    return store.changeSubscriptionStatus(id, status);
  }

  return {
    plans: computed(() => store.plans),
    subscriptions: computed(() => store.subscriptions),
    invoices: computed(() => store.invoices),
    error: computed(() => store.error),
    load,
    loadInvoices,
    changePlan,
    renew,
    setStatus,
    subscriptionFor: (tenantSlug: string) =>
      store.subscriptions.find((subscription) => subscription.tenantSlug === tenantSlug) ?? null,
  };
}