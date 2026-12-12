<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import OrderList from '../../../components/domain/orders/OrderList.vue';

definePageMeta({ layout: 'client' });

const tenantStore = useTenantStore();
const orders = useOrders(tenantStore.slug ?? '');

onMounted(() => {
  if (tenantStore.slug) {
    void orders.load();
  }
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold text-ink-1">Мои заказы</h1>
      <NuxtLink to="/client/menu" class="text-sm text-brand">← В меню</NuxtLink>
    </div>

    <OrderList
      :orders="orders.orders.value"
      :loading="orders.loading.value"
      link-to="/client/orders/"
    />
  </div>
</template>