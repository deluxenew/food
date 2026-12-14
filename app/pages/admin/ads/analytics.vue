<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useRevenueAnalytics } from '../../../composables/domain/analytics/useRevenueAnalytics';
import MetricCard from '../../../components/domain/analytics/MetricCard.vue';
import AdFunnelChart from '../../../components/domain/analytics/AdFunnelChart.vue';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const analytics = useRevenueAnalytics(() => tenantStore.slug ?? '');

onMounted(() => {
  if (tenantStore.slug) {
    void analytics.load();
  }
});

const ctr = computed(() => {
  const stages = analytics.funnel.value;
  const impressions = stages.find((stage) => stage.stage === 'impressions')?.value ?? 0;
  const clicks = stages.find((stage) => stage.stage === 'clicks')?.value ?? 0;
  return impressions > 0 ? ((clicks / impressions) * 100).toFixed(1) : '0.0';
});

const conversion = computed(() => {
  const stages = analytics.funnel.value;
  const clicks = stages.find((stage) => stage.stage === 'clicks')?.value ?? 0;
  const orders = stages.find((stage) => stage.stage === 'orders')?.value ?? 0;
  return clicks > 0 ? ((orders / clicks) * 100).toFixed(1) : '0.0';
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Рекламная аналитика</h1>

    <AppSkeleton v-if="analytics.loading.value && analytics.funnel.value.length === 0" :lines="3" />

    <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <AdFunnelChart :stages="analytics.funnel.value" />

      <div v-if="analytics.funnel.value.length >= 2" class="card flex flex-col gap-3 p-4">
        <h3 class="text-sm font-semibold text-ink-1">Ключевые метрики</h3>
        <MetricCard
          label="CTR"
          :value="`${ctr}%`"
        />
        <MetricCard
          label="Конверсия в заказ"
          :value="`${conversion}%`"
        />
      </div>
    </div>
  </div>
</template>