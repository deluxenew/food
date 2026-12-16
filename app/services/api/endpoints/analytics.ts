/**
 * Analytics API.
 * Real: GET /tenant/analytics/orders?days= — дневные строки DailyStats (desc).
 * Метрики дашборда агрегируются на клиенте; adFunnel и topProducts — из строк.
 * Платформа: GET /platform/analytics + MRR из /platform/subscriptions.
 */

import { apiFetch } from '../http';
import { mapMoney } from '../mappers';
import type { BackendDailyStats, BackendPlatformStats } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { analyticsRepository } from '../../mock/repositories/analyticsRepository';
import { percentDelta } from '../../../utils/money';
import type {
  AdFunnelStage,
  DashboardMetrics,
  PlatformDashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../../types/domains/analytics';

/** Сумма выручки строк (копейки). */
function sumRevenue(rows: BackendDailyStats[]): number {
  return rows.reduce((acc, row) => acc + mapMoney(row.revenue), 0);
}

function sumOrders(rows: BackendDailyStats[]): number {
  return rows.reduce((acc, row) => acc + row.orderCount, 0);
}

/** Дельта последних 15 дней к предыдущим 15 (0 если базы нет). */
function windowDelta(rows: BackendDailyStats[], pick: (rows: BackendDailyStats[]) => number): number {
  const current = pick(rows.slice(0, 15));
  const previous = pick(rows.slice(15, 30));
  return percentDelta(current, previous) ?? 0;
}

function buildMetrics(rows: BackendDailyStats[]): DashboardMetrics {
  return {
    revenue30d: sumRevenue(rows),
    orders30d: sumOrders(rows),
    avgOrderValue: sumOrders(rows) > 0 ? Math.round(sumRevenue(rows) / sumOrders(rows)) : 0,
    revenueDelta: windowDelta(rows, sumRevenue),
    ordersDelta: windowDelta(rows, sumOrders),
  };
}

export const analyticsApi = {
  async dashboard(tenantSlug: string): Promise<DashboardMetrics> {
    if (isMockMode()) return analyticsRepository.dashboard(tenantSlug);
    const rows = await apiFetch<BackendDailyStats[]>('/tenant/analytics/orders', { tenantSlug, query: { days: 30 } });
    return buildMetrics(rows);
  },

  async revenue(tenantSlug: string, days = 30): Promise<RevenuePoint[]> {
    if (isMockMode()) return analyticsRepository.revenue(tenantSlug, days);
    const rows = await apiFetch<BackendDailyStats[]>('/tenant/analytics/orders', { tenantSlug, query: { days } });
    return rows.map((row) => ({
      date: `${row.date}T00:00:00.000Z`,
      revenue: mapMoney(row.revenue),
      orders: row.orderCount,
    }));
  },

  async topProducts(tenantSlug: string): Promise<TopProduct[]> {
    if (isMockMode()) return analyticsRepository.topProducts(tenantSlug);
    const rows = await apiFetch<BackendDailyStats[]>('/tenant/analytics/orders', { tenantSlug, query: { days: 30 } });
    // topProducts каждой строки: [{name, quantity, revenueKopecks}] — агрегируем
    // по имени (выручка суммируется, а не остаётся нулевой).
    const totals = new Map<string, { quantitySold: number; revenue: number }>();
    for (const row of rows) {
      if (!Array.isArray(row.topProducts)) continue;
      for (const entry of row.topProducts as { name: string; quantity: number; revenueKopecks?: number }[]) {
        const current = totals.get(entry.name) ?? { quantitySold: 0, revenue: 0 };
        current.quantitySold += entry.quantity;
        current.revenue += typeof entry.revenueKopecks === 'number' ? entry.revenueKopecks : 0;
        totals.set(entry.name, current);
      }
    }
    return [...totals.entries()]
      .map(([name, value]) => ({ productId: name, name, quantitySold: value.quantitySold, revenue: value.revenue }))
      .sort((a, b) => b.quantitySold - a.quantitySold)
      .slice(0, 10);
  },

  async adFunnel(): Promise<AdFunnelStage[]> {
    if (isMockMode()) return analyticsRepository.adFunnel();
    // Backend-аналитика рекламы — PREMIUM-фича (403 для демо); пустая воронка.
    return [];
  },

  async platformDashboard(): Promise<PlatformDashboardMetrics> {
    if (isMockMode()) return analyticsRepository.platformDashboard();
    const [platformRows, subscriptions] = await Promise.all([
      apiFetch<BackendPlatformStats[]>('/platform/analytics'),
      apiFetch<Array<{ amount: string; status: string }>>('/platform/subscriptions'),
    ]);
    // Сводим все строки всех тенантов в одну сводку.
    const allStats: BackendDailyStats[] = platformRows.flatMap((entry) => entry.stats);
    const base = buildMetrics(allStats);
    const mrr = subscriptions
      .filter((subscription) => subscription.status === 'ACTIVE')
      .reduce((acc, subscription) => acc + mapMoney(subscription.amount), 0);
    return {
      ...base,
      mrr,
      churnRate: 0,
      activeTenants: platformRows.length,
    };
  },
};