<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { useRealtimeStore } from '../../../stores/realtime';
import { useUiStore } from '../../../stores/ui';
import { ORDER_STATUS_FLOW, ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import OrderList from '../../../components/domain/orders/OrderList.vue';
import type { OrderStatus } from '../../../types/domains/orders';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const orders = useOrders(() => tenantStore.slug ?? '');
const realtime = useRealtimeStore();
const uiStore = useUiStore();

const statusFilter = ref<OrderStatus | null>(null);
const statuses: OrderStatus[] = [...ORDER_STATUS_FLOW, 'cancelled'];

/**
 * R3-2: server-driven пагинация — страница живёт в store (loadPage делает
 * ОДИН запрос за страницей); UI-пагинация берёт total/totalPages из meta
 * ответа. Клиентский paginate() удалён как дублирующий logic.
 */
const page = computed({
  get: () => orders.page.value,
  set: (next: number) => {
    if (next === orders.page.value || !tenantStore.slug) return;
    void orders.loadPage({ page: next });
  },
});
const totalPages = computed(() => orders.meta.value?.totalPages ?? 1);

let offRealtime: (() => void) | null = null;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

onMounted(() => {
  if (tenantStore.slug) {
    void orders.loadPage();
  }
  // Realtime: новый заказ — список обновляется без polling (debounce 500ms:
  // пик заказов не должен спамить REST). Текущий фильтр и страница сохраняются.
  offRealtime = realtime.on((event, payload) => {
    if (event !== 'order:created') return;
    const orderNumber = payload['orderNumber'];
    if (typeof orderNumber === 'number') {
      uiStore.addToast(`Новый заказ №${orderNumber}`, 'info');
    }
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      if (tenantStore.slug) void orders.loadPage({ status: statusFilter.value ?? undefined });
    }, 500);
  });
});

onBeforeUnmount(() => {
  offRealtime?.();
  offRealtime = null;
  if (reloadTimer) clearTimeout(reloadTimer);
});

async function onFilter(status: OrderStatus | null): Promise<void> {
  statusFilter.value = status;
  // Смена фильтра — возвращаемся на первую страницу.
  if (tenantStore.slug) {
    await orders.loadPage({ page: 1, status: status ?? undefined });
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

    <!-- N8/R3-2: пагинация (видна при >1 страницы; data-testid прокидывается в nav). -->
    <AppPagination
      v-model="page"
      :page="page"
      :total-pages="totalPages"
      data-testid="orders-pagination"
    />
  </div>
</template>