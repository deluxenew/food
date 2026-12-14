/** Дашборд-метрики тенанта. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useAnalyticsStore } from '../../../stores/domain/analytics';
import type { DashboardMetrics } from '../../../types/domains/analytics';

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useDashboardMetrics(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useAnalyticsStore();

  async function load(): Promise<DashboardMetrics | null> {
    await store.loadDashboard(toValue(tenantSlug));
    return store.metrics;
  }

  return {
    metrics: computed(() => store.metrics),
    loading: computed(() => store.loading),
    load,
  };
}
