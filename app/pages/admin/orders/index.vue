<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { ORDER_STATUS_FLOW, ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import OrderList from '../../../components/domain/orders/OrderList.vue';
import type { OrderStatus } from '../../../types/domains/orders';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const orders = useOrders(tenantStore.slug ?? '');

const statusFilter = ref<OrderStatus | null>(null);
const statuses: OrderStatus[] = [...ORDER_STATUS_FLOW, 'cancelled'];

onMounted(() => {
  if (tenantStore.slug) {
    void orders.load();
  }
});

async function onFilter(status: OrderStatus | null): Promise<void> {
  statusFilter.value = status;
  if (tenantStore.slug) {
    await orders.load(status ?? undefined);
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Заказы</h1>

    <div class="flex flex-wrap gap-1">
      <button
        type="button"
        class="btn btn-sm"
        :class="statusFilter === null ? 'btn-primary' : 'btn-secondary'"
        data-testid="order-filter-all"
        @click="onFilter(null)"
      >
        Все
      </button>
      <button
        v-for="status in statuses"
        :key="status"
        type="button"
        class="btn btn-sm"
        :class="statusFilter === status ? 'btn-primary' : 'btn-secondary'"
        :data-testid="`order-filter-${status}`"
        @click="onFilter(status)"
      >
        {{ ORDER_STATUS_META[status].label }}
      </button>
    </div>

    <OrderList :orders="orders.orders.value" :loading="orders.loading.value" link-to="/admin/orders/" />
  </div>
</template>