<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useRevenueAnalytics } from '../../../composables/domain/analytics/useRevenueAnalytics';
import { formatMoney } from '../../../utils/money';
import MetricCard from '../../../components/domain/analytics/MetricCard.vue';
import RevenueChart from '../../../components/domain/analytics/RevenueChart.vue';
import TopProductsTable from '../../../components/domain/analytics/TopProductsTable.vue';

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
    <h1 class="text-xl font-semibold text-ink-1">Аналитика</h1>

    <div v-if="analytics.metrics.value" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricCard label="Выручка (30 дней)" :value="formatMoney(analytics.metrics.value.revenue30d)" :delta="analytics.metrics.value.revenueDelta" />
      <MetricCard label="Заказы (30 дней)" :value="analytics.metrics.value.orders30d" :delta="analytics.metrics.value.ordersDelta" />
      <MetricCard label="CTR рекламы" :value="`${ctr}%`" />
      <MetricCard label="Конверсия" :value="`${conversion}%`" />
    </div>

    <RevenueChart :points="analytics.revenue.value" />

    <section>
      <h2 class="mb-2 text-base font-semibold text-ink-1">Топ товаров</h2>
      <TopProductsTable :products="analytics.topProducts.value" />
    </section>
  </div>
</template>