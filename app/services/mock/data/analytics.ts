/** Mock-аналитика: детерминированный генератор данных за 30 дней. */

import type {
  AdFunnelStage,
  DashboardMetrics,
  PlatformDashboardMetrics,
  RevenuePoint,
  TopProduct,
} from '../../../types/domains/analytics';

/** Простой seeded PRNG, чтобы данные были стабильны между перезагрузками. */
function seeded(index: number): number {
  const x = Math.sin(index * 999) * 10000;
  return x - Math.floor(x);
}

export function revenueSeries(tenantSlug: string, days = 30): RevenuePoint[] {
  const base = tenantSlug === 'demo-shaurma' ? 45_000 : 18_000;
  const points: RevenuePoint[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(today.getTime() - i * 86_400_000);
    const noise = seeded(i + days + tenantSlug.length);
    const weekendBoost = date.getDay() === 5 || date.getDay() === 6 ? 1.35 : 1;
    const revenue = Math.round(base * weekendBoost * (0.75 + noise * 0.6));
    const orders = Math.max(1, Math.round(revenue / 35_000 + noise * 4));
    points.push({ date: date.toISOString(), revenue, orders });
  }
  return points;
}

export function topProducts(tenantSlug: string): TopProduct[] {
  if (tenantSlug === 'costroma-grill') {
    return [
      { productId: 'pr-10', name: 'Гриль-шаурма с курицей', quantitySold: 210, revenue: 7_350_000 },
      { productId: 'pr-12', name: 'Комбо «Гриль»', quantitySold: 96, revenue: 3_744_000 },
      { productId: 'pr-11', name: 'Компот', quantitySold: 88, revenue: 484_000 },
    ];
  }
  return [
    { productId: 'pr-1', name: 'Шаурма с курицей', quantitySold: 812, revenue: 25_984_000 },
    { productId: 'pr-2', name: 'Шаурма с говядиной острая', quantitySold: 540, revenue: 20_520_000 },
    { productId: 'pr-8', name: 'Комбо «Сытное»', quantitySold: 322, revenue: 14_490_000 },
    { productId: 'pr-3', name: 'Шаурма vegetable', quantitySold: 210, revenue: 5_880_000 },
    { productId: 'pr-4', name: 'Картофель фри', quantitySold: 188, revenue: 2_256_000 },
  ];
}

export function dashboardMetrics(tenantSlug: string): DashboardMetrics {
  const series = revenueSeries(tenantSlug);
  const revenue30d = series.reduce((acc, point) => acc + point.revenue, 0);
  const orders30d = series.reduce((acc, point) => acc + point.orders, 0);
  const prev = series.slice(0, 15).reduce((acc, point) => acc + point.revenue, 0);
  const curr = series.slice(15).reduce((acc, point) => acc + point.revenue, 0);
  return {
    revenue30d,
    orders30d,
    avgOrderValue: orders30d > 0 ? Math.round(revenue30d / orders30d) : 0,
    revenueDelta: prev > 0 ? Math.round(((curr - prev) / prev) * 1000) / 10 : 0,
    ordersDelta: prev > 0 ? Math.round(((curr - prev) / prev) * 1000) / 10 : 0,
  };
}

export function platformMetrics(): PlatformDashboardMetrics {
  return {
    revenue30d: 12_450_000,
    orders30d: 3420,
    avgOrderValue: 3640,
    revenueDelta: 8.4,
    ordersDelta: 5.1,
    mrr: 89_000,
    churnRate: 2.3,
    activeTenants: 2,
  };
}

export function adFunnel(): AdFunnelStage[] {
  return [
    { stage: 'impressions', value: 7490 },
    { stage: 'clicks', value: 370 },
    { stage: 'orders', value: 96 },
    { stage: 'revenue', value: 3_420_00 },
  ];
}