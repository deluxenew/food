<template>
  <div class="card p-4">
    <h3 class="mb-3 text-sm font-semibold text-ink-1">Воронка рекламы</h3>
    <div class="flex flex-col gap-2" data-testid="ad-funnel">
      <p v-if="stages.length === 0" class="text-sm text-ink-3" data-testid="ad-funnel-empty">
        Нет рекламных данных — воронка появится после первого показа кампании.
      </p>
      <div v-for="stage in stages" :key="stage.stage">
        <div class="flex justify-between text-xs text-ink-2">
          <span>{{ STAGE_LABELS[stage.stage] }}</span>
          <span class="tabular-nums">{{ formatValue(stage) }}</span>
        </div>
        <div class="mt-0.5 h-2 rounded-full bg-surface-3">
          <div class="h-2 rounded-full bg-brand" :style="{ width: `${barWidth(stage)}%` }" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatMoney } from '../../../utils/money';
import type { AdFunnelStage } from '../../../types/domains/analytics';

const props = defineProps<{
  stages: AdFunnelStage[];
}>();

const STAGE_LABELS: Record<AdFunnelStage['stage'], string> = {
  impressions: 'Показы',
  clicks: 'Клики',
  orders: 'Заказы',
  revenue: 'Выручка',
};

const maxValue = computed(() => Math.max(...props.stages.map((stage) => stage.value), 1));

function barWidth(stage: AdFunnelStage): number {
  return Math.max(2, Math.round((stage.value / maxValue.value) * 100));
}

function formatValue(stage: AdFunnelStage): string {
  return stage.stage === 'revenue' ? formatMoney(stage.value) : String(stage.value);
}
</script>