/** Выручка и топ-товары + подготовка данных для графиков. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useAnalyticsStore } from '../../../stores/domain/analytics';
import type { RevenuePoint } from '../../../types/domains/analytics';

/** Нормализация выручки в диапазон 0..1 для SVG-графиков. */
export function normalizeSeries(points: RevenuePoint[]): { x: number; y: number }[] {
  if (points.length === 0) return [];
  const max = Math.max(...points.map((point) => point.revenue), 1);
  return points.map((point, index) => ({
    x: points.length === 1 ? 0 : index / (points.length - 1),
    y: point.revenue / max,
  }));
}

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useRevenueAnalytics(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useAnalyticsStore();

  return {
    metrics: computed(() => store.metrics),
    revenue: computed(() => store.revenue),
    topProducts: computed(() => store.topProducts),
    funnel: computed(() => store.funnel),
    loading: computed(() => store.loading),
    load: () => store.loadDashboard(toValue(tenantSlug)),
    normalizeSeries,
  };
}
