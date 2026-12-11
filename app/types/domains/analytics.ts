import type { ID, ISODateTime, MoneyCents } from '../common';

export interface MetricSnapshot {
  label: string;
  value: number | string;
  /** Изменение к прошлому периоду в процентах. */
  delta: number | null;
}

export interface RevenuePoint {
  date: ISODateTime;
  revenue: MoneyCents;
  orders: number;
}

export interface TopProduct {
  productId: ID;
  name: string;
  quantitySold: number;
  revenue: MoneyCents;
}

export interface AdFunnelStage {
  stage: 'impressions' | 'clicks' | 'orders' | 'revenue';
  value: number;
}

export interface DashboardMetrics {
  revenue30d: MoneyCents;
  orders30d: number;
  avgOrderValue: MoneyCents;
  revenueDelta: number;
  ordersDelta: number;
}

export interface PlatformDashboardMetrics extends DashboardMetrics {
  /** MRR — monthly recurring revenue, копейки. */
  mrr: MoneyCents;
  churnRate: number;
  activeTenants: number;
}