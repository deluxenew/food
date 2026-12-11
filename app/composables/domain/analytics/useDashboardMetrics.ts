/** Дашборд-метрики тенанта. */

import { useAnalyticsStore } from '../../../stores/domain/analytics';
import type { DashboardMetrics } from '../../../types/domains/analytics';

export function useDashboardMetrics(tenantSlug: string) {
  const store = useAnalyticsStore();

  async function load(): Promise<DashboardMetrics | null> {
    await store.loadDashboard(tenantSlug);
    return store.metrics;
  }

  return {
    metrics: computed(() => store.metrics),
    loading: computed(() => store.loading),
    load,
  };
}