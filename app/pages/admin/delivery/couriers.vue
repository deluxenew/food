<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useCouriers } from '../../../composables/domain/delivery/useCouriers';
import type { TableColumn } from '../../../types/common';
import type { Courier } from '../../../types/domains/delivery';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const couriers = useCouriers(() => tenantStore.slug ?? '');

const columns: TableColumn[] = [
  { key: 'name', label: 'Курьер' },
  { key: 'phone', label: 'Телефон' },
  { key: 'status', label: 'Статус' },
  { key: 'activeOrders', label: 'Активные заказы' },
  { key: 'rating', label: 'Рейтинг' },
];

onMounted(() => {
  if (tenantStore.slug) {
    void couriers.load();
  }
});

const rows = computed<Array<Record<string, unknown>>>(() =>
  couriers.couriers.value.map((courier) => ({
    id: courier.id,
    name: courier.name,
    phone: courier.phone ?? '—',
    courier,
    activeOrders: courier.activeOrders,
    rating: courier.rating.toFixed(1),
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Курьеры</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="couriers-table">
      <template #cell-status="{ row }">
        <AppBadge
          :label="couriers.meta[(row['courier'] as Courier).status].label"
          :tone="couriers.meta[(row['courier'] as Courier).status].tone"
        />
      </template>
    </AppTable>
  </div>
</template>