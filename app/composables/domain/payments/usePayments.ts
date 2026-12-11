/** Платежи: методы, платежи, payment intent (placeholder). */

import { usePaymentsStore } from '../../../stores/domain/payments';
import { paymentsApi } from '../../../services/api/endpoints/payments';
import type { PaymentMethod } from '../../../types/domains/payments';

export function usePayments(tenantSlug: string) {
  const store = usePaymentsStore();

  async function load(): Promise<void> {
    await Promise.all([store.loadMethods(tenantSlug), store.loadPayments(tenantSlug)]);
  }

  async function createIntent(orderId: string): Promise<{ intentId: string; status: string } | null> {
    try {
      return await paymentsApi.createPaymentIntent(tenantSlug, orderId);
    } catch {
      return null;
    }
  }

  return {
    store,
    methods: computed(() => store.methods),
    payments: computed(() => store.payments),
    loading: computed(() => store.loading),
    load,
    createIntent,
    methodById: (id: string): PaymentMethod | undefined =>
      store.methods.find((method) => method.id === id),
  };
}