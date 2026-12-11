/** Mock-репозиторий аналитики. */

import type {
  AdFunnelStage,
  DashboardMetrics,
  PlatformDashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../../types/domains/analytics';
import {
  adFunnel,
  dashboardMetrics,
  platformMetrics,
  revenueSeries,
  topProducts,
} from '../data/analytics';
import { simulateLatency } from '../mockMode';

export const analyticsRepository = {
  async dashboard(tenantSlug: string): Promise<DashboardMetrics> {
    await simulateLatency(80);
    return dashboardMetrics(tenantSlug);
  },

  async revenue(tenantSlug: string, days = 30): Promise<RevenuePoint[]> {
    await simulateLatency(70);
    return revenueSeries(tenantSlug, days);
  },

  async topProducts(tenantSlug: string): Promise<TopProduct[]> {
    await simulateLatency(60);
    return topProducts(tenantSlug);
  },

  async adFunnel(): Promise<AdFunnelStage[]> {
    await simulateLatency(50);
    return adFunnel();
  },

  async platformDashboard(): Promise<PlatformDashboardMetrics> {
    await simulateLatency(80);
    return platformMetrics();
  },
};