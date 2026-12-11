/** Analytics API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { analyticsRepository } from '../../mock/repositories/analyticsRepository';
import type {
  AdFunnelStage,
  DashboardMetrics,
  PlatformDashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../../types/domains/analytics';

export const analyticsApi = {
  async dashboard(tenantSlug: string): Promise<DashboardMetrics> {
    if (isMockMode()) return analyticsRepository.dashboard(tenantSlug);
    return apiFetch<DashboardMetrics>('/analytics/dashboard', { tenantSlug });
  },

  async revenue(tenantSlug: string, days = 30): Promise<RevenuePoint[]> {
    if (isMockMode()) return analyticsRepository.revenue(tenantSlug, days);
    return apiFetch<RevenuePoint[]>('/analytics/revenue', { tenantSlug, query: { days } });
  },

  async topProducts(tenantSlug: string): Promise<TopProduct[]> {
    if (isMockMode()) return analyticsRepository.topProducts(tenantSlug);
    return apiFetch<TopProduct[]>('/analytics/top-products', { tenantSlug });
  },

  async adFunnel(): Promise<AdFunnelStage[]> {
    if (isMockMode()) return analyticsRepository.adFunnel();
    return apiFetch<AdFunnelStage[]>('/analytics/ad-funnel');
  },

  async platformDashboard(): Promise<PlatformDashboardMetrics> {
    if (isMockMode()) return analyticsRepository.platformDashboard();
    return apiFetch<PlatformDashboardMetrics>('/analytics/platform');
  },
};