<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useDelivery } from '../../../composables/domain/delivery/useDelivery';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import DeliveryMap from '../../../components/domain/delivery/DeliveryMap.vue';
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

/**
 * Продвижение статусов строго по backend-цепочке
 * ASSIGNED → PICKED_UP → DELIVERING → DELIVERED. WAITING («Ждёт курьера»)
 * не продвигается — сначала назначение курьера (POST /assign).
 */
const assignSelection = ref<Record<string, string>>({});

async function onAdvanceStatus(assignment: DeliveryAssignment): Promise<void> {
  const nextByStatus: Partial<Record<DeliveryAssignmentStatus, DeliveryAssignmentStatus>> = {
    assigned: 'picked_up',
    picked_up: 'delivering',
    delivering: 'delivered',
  };
  const next = nextByStatus[assignment.status];
  if (!next) return;
  try {
    await delivery.setStatus(assignment.id, next);
    uiStore.addToast('Статус доставки обновлён', 'success');
  } catch (error) {
    uiStore.addToast(error instanceof Error && error.message ? error.message : 'Не удалось обновить статус', 'danger');
  }
}

async function onAssignCourier(assignment: DeliveryAssignment): Promise<void> {
  const courierId = assignSelection.value[assignment.id] ?? '';
  if (!courierId) {
    uiStore.addToast('Выберите курьера для назначения', 'warning');
    return;
  }
  try {
    await delivery.assign(assignment.orderId, courierId);
    await delivery.load();
    uiStore.addToast('Курьер назначен', 'success');
  } catch (error) {
    uiStore.addToast(error instanceof Error && error.message ? error.message : 'Не удалось назначить курьера', 'danger');
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Активные доставки</h1>

    <DeliveryMap :location="null" title="Карта доставки" />

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="deliveries-table">
      <template #cell-status="{ row }">
        <DeliveryStatusBadge :status="(row['assignment'] as DeliveryAssignment).status" />
      </template>
      <template #cell-actions="{ row }">
        <!-- WAITING: сначала назначение курьера, «Дальше» недоступно. -->
        <div v-if="(row['assignment'] as DeliveryAssignment).status === 'waiting'" class="flex items-center gap-2">
          <select
            class="rounded-lg border border-line bg-surface px-2 py-1 text-sm text-ink-1"
            data-testid="delivery-assign-courier"
            :value="assignSelection[(row['assignment'] as DeliveryAssignment).id] ?? ''"
            @change="assignSelection[(row['assignment'] as DeliveryAssignment).id] = ($event.target as HTMLSelectElement).value"
          >
            <option value="" disabled>Курьер…</option>
            <option v-for="courier in delivery.store.couriers" :key="courier.id" :value="courier.id">
              {{ courier.name }}
            </option>
          </select>
          <AppButton size="sm" data-testid="delivery-assign" @click="onAssignCourier(row['assignment'] as DeliveryAssignment)">
            Назначить
          </AppButton>
        </div>
        <AppButton
          v-else-if="(row['assignment'] as DeliveryAssignment).status !== 'delivered' && (row['assignment'] as DeliveryAssignment).status !== 'failed'"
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