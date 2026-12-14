/** Платежи: методы, платежи, payment intent (placeholder). */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { usePaymentsStore } from '../../../stores/domain/payments';
import { paymentsApi } from '../../../services/api/endpoints/payments';
import type { PaymentMethod } from '../../../types/domains/payments';

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function usePayments(tenantSlug: MaybeRefOrGetter<string>) {
  const store = usePaymentsStore();

  async function load(): Promise<void> {
    const slug = toValue(tenantSlug);
    await Promise.all([store.loadMethods(slug), store.loadPayments(slug)]);
  }

  /** Только методы оплаты — статика, доступна гостю на checkout. */
  async function loadMethodsOnly(): Promise<void> {
    await store.loadMethods(toValue(tenantSlug));
  }

  async function createIntent(orderId: string): Promise<{ intentId: string; status: string } | null> {
    try {
      return await paymentsApi.createPaymentIntent(toValue(tenantSlug), orderId);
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
    loadMethodsOnly,
    createIntent,
    methodById: (id: string): PaymentMethod | undefined =>
      store.methods.find((method) => method.id === id),
  };
}
