<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import { useDashboardMetrics } from '../../composables/domain/analytics/useDashboardMetrics';
import { useOrders } from '../../composables/domain/orders/useOrders';
import { formatMoney } from '../../utils/money';
import MetricCard from '../../components/domain/analytics/MetricCard.vue';
import OrderList from '../../components/domain/orders/OrderList.vue';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const metrics = useDashboardMetrics(() => tenantStore.slug ?? '');
const orders = useOrders(() => tenantStore.slug ?? '');

onMounted(() => {
  const slug = tenantStore.slug;
  if (!slug) return;
  void metrics.load();
  void orders.load();
});

const recentOrders = computed(() => orders.orders.value.slice(0, 5));
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Дашборд</h1>

    <AppSkeleton v-if="metrics.loading.value" :lines="2" />
    <div v-else-if="metrics.metrics.value" class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <MetricCard
        label="Выручка (30 дней)"
        :value="formatMoney(metrics.metrics.value.revenue30d)"
        :delta="metrics.metrics.value.revenueDelta"
      />
      <MetricCard label="Заказы (30 дней)" :value="metrics.metrics.value.orders30d" :delta="metrics.metrics.value.ordersDelta" />
      <MetricCard label="Средний чек" :value="formatMoney(metrics.metrics.value.avgOrderValue)" />
      <MetricCard label="Заказов сегодня" :value="orders.orders.value.length" />
    </div>

    <section>
      <div class="mb-2 flex items-center justify-between">
        <h2 class="text-base font-semibold text-ink-1">Последние заказы</h2>
        <NuxtLink to="/admin/orders" class="text-sm text-brand">Все заказы →</NuxtLink>
      </div>
      <OrderList :orders="recentOrders" :loading="orders.loading.value" link-to="/admin/orders/" />
    </section>
  </div>
</template>