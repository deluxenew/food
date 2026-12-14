<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useDelivery } from '../../../composables/domain/delivery/useDelivery';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import DeliveryMapPlaceholder from '../../../components/domain/delivery/DeliveryMapPlaceholder.vue';
import DeliveryStatusBadge from '../../../components/domain/delivery/DeliveryStatusBadge.vue';
import type { TableColumn } from '../../../types/common';
import type { DeliveryAssignment, DeliveryAssignmentStatus } from '../../../types/domains/delivery';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const delivery = useDelivery(() => tenantStore.slug ?? '');
const uiStore = useUiStore();

const columns: TableColumn[] = [
  { key: 'orderNumber', label: 'Заказ' },
  { key: 'courierName', label: 'Курьер' },
  { key: 'address', label: 'Адрес' },
  { key: 'eta', label: 'ETA' },
  { key: 'status', label: 'Статус' },
  { key: 'actions', label: '' },
];

onMounted(() => {
  if (tenantStore.slug) {
    void delivery.load();
  }
});

const rows = computed<Array<Record<string, unknown>>>(() =>
  delivery.active.value.map((assignment) => ({
    id: assignment.id,
    orderNumber: `№${assignment.orderNumber}`,
    courierName: assignment.courierName,
    address: assignment.address,
    eta: assignment.etaMinutes !== null ? `${assignment.etaMinutes} мин` : '—',
    assignment,
  })),
);

async function onAdvanceStatus(assignment: DeliveryAssignment): Promise<void> {
  const next: DeliveryAssignmentStatus =
    assignment.status === 'assigned' ? 'picked_up' : assignment.status === 'picked_up' ? 'delivered' : 'delivered';
  await delivery.setStatus(assignment.id, next);
  uiStore.addToast('Статус доставки обновлён', 'success');
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Активные доставки</h1>

    <DeliveryMapPlaceholder />

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="deliveries-table">
      <template #cell-status="{ row }">
        <DeliveryStatusBadge :status="(row['assignment'] as DeliveryAssignment).status" />
      </template>
      <template #cell-actions="{ row }">
        <AppButton
          v-if="(row['assignment'] as DeliveryAssignment).status !== 'delivered' && (row['assignment'] as DeliveryAssignment).status !== 'failed'"
          size="sm"
          variant="secondary"
          data-testid="delivery-advance"
          @click="onAdvanceStatus(row['assignment'] as DeliveryAssignment)"
        >
          Дальше
        </AppButton>
        <span v-else class="text-xs text-ink-3">{{ formatDateTime(String((row['assignment'] as DeliveryAssignment).updatedAt)) }}</span>
      </template>
    </AppTable>
  </div>
</template>