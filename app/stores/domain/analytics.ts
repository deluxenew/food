/** Доменный store аналитики. */

import { defineStore } from 'pinia';
import { analyticsApi } from '../../services/api/endpoints/analytics';
import type {
  AdFunnelStage,
  DashboardMetrics,
  PlatformDashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../types/domains/analytics';

interface AnalyticsState {
  metrics: DashboardMetrics | null;
  revenue: RevenuePoint[];
  topProducts: TopProduct[];
  funnel: AdFunnelStage[];
  platformMetrics: PlatformDashboardMetrics | null;
  loading: boolean;
}

export const useAnalyticsStore = defineStore('analytics', {
  state: (): AnalyticsState => ({
    metrics: null,
    revenue: [],
    topProducts: [],
    funnel: [],
    platformMetrics: null,
    loading: false,
  }),

  actions: {
    async loadDashboard(tenantSlug: string): Promise<void> {
      this.loading = true;
      try {
        const [metrics, revenue, topProducts, funnel] = await Promise.all([
          analyticsApi.dashboard(tenantSlug),
          analyticsApi.revenue(tenantSlug),
          analyticsApi.topProducts(tenantSlug),
          analyticsApi.adFunnel(),
        ]);
        this.metrics = metrics;
        this.revenue = revenue;
        this.topProducts = topProducts;
        this.funnel = funnel;
      } finally {
        this.loading = false;
      }
    },

    async loadPlatformDashboard(): Promise<void> {
      this.loading = true;
      try {
        this.platformMetrics = await analyticsApi.platformDashboard();
      } finally {
        this.loading = false;
      }
    },

    /**
     * Сброс tenant-scoped состояния (при смене тенанта, N4).
     * platformMetrics — платформенный, не сбрасываем.
     */
    reset(): void {
      this.metrics = null;
      this.revenue = [];
      this.topProducts = [];
      this.funnel = [];
      this.loading = false;
    },
  },
});