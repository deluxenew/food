/** Подписки и тарифы (platform billing). */

import { usePaymentsStore } from '../../../stores/domain/payments';
import type { SubscriptionPlanId } from '../../../types/domains/payments';

export function useSubscription() {
  const store = usePaymentsStore();

  async function load(): Promise<void> {
    await Promise.all([store.loadPlans(), store.loadSubscriptions()]);
  }

  async function changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<void> {
    await store.changePlan(tenantSlug, planId);
  }

  return {
    plans: computed(() => store.plans),
    subscriptions: computed(() => store.subscriptions),
    load,
    changePlan,
    subscriptionFor: (tenantSlug: string) =>
      store.subscriptions.find((subscription) => subscription.tenantSlug === tenantSlug) ?? null,
  };
}