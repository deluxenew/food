<script setup lang="ts">
import { useAnalyticsStore } from '../../../stores/domain/analytics';
import { formatMoney } from '../../../utils/money';
import MetricCard from '../../../components/domain/analytics/MetricCard.vue';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const analyticsStore = useAnalyticsStore();

onMounted(() => {
  void analyticsStore.loadPlatformDashboard();
});

const metrics = computed(() => analyticsStore.platformMetrics);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Платформенная аналитика</h1>

    <AppSkeleton v-if="!metrics" :lines="3" />

    <div v-else class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricCard label="MRR" :value="formatMoney(metrics.mrr)" />
      <MetricCard label="Активные тенанты" :value="metrics.activeTenants" />
      <MetricCard label="Churn rate" :value="`${metrics.churnRate}%`" />
      <MetricCard label="Выручка платформы (30 дней)" :value="formatMoney(metrics.revenue30d)" :delta="metrics.revenueDelta" />
      <MetricCard label="Заказы (30 дней)" :value="metrics.orders30d" :delta="metrics.ordersDelta" />
      <MetricCard label="Средний чек" :value="formatMoney(metrics.avgOrderValue)" />
    </div>
  </div>
</template>