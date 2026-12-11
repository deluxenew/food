<template>
  <div class="card p-4">
    <h3 class="mb-2 text-sm font-semibold text-ink-1">Выручка за период</h3>
    <svg v-if="points.length" viewBox="0 0 100 40" preserveAspectRatio="none" class="h-32 w-full" data-testid="revenue-chart">
      <polyline
        :points="polylinePoints"
        fill="none"
        stroke="var(--color-brand)"
        stroke-width="1.5"
        vector-effect="non-scaling-stroke"
      />
      <polyline
        :points="areaPoints"
        fill="var(--color-brand)"
        opacity="0.12"
        stroke="none"
      />
    </svg>
    <p v-else class="py-6 text-center text-xs text-ink-3">Нет данных</p>
  </div>
</template>

<script setup lang="ts">
import { normalizeSeries } from '../../../composables/domain/analytics/useRevenueAnalytics';
import type { RevenuePoint } from '../../../types/domains/analytics';

const props = defineProps<{
  points: RevenuePoint[];
}>();

const polylinePoints = computed(() => {
  const normalized = normalizeSeries(props.points);
  return normalized.map((point) => `${(point.x * 100).toFixed(2)},${(40 - point.y * 38).toFixed(2)}`).join(' ');
});

const areaPoints = computed(() => {
  if (normalizedIsEmpty()) return '';
  const line = polylinePoints.value;
  return `0,40 ${line} 100,40`;
});

function normalizedIsEmpty(): boolean {
  return props.points.length === 0;
}
</script>