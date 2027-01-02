<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useAuthStore } from '../../../stores/auth';
import { useUiStore } from '../../../stores/ui';
import { useDeliveryStore } from '../../../stores/domain/delivery';
import { useCouriers } from '../../../composables/domain/delivery/useCouriers';
import type { BadgeTone, TableColumn } from '../../../types/common';
import type { Courier, CourierApproval, CourierDecisionAction, CourierTransport, ZonePolygonEntry } from '../../../types/domains/delivery';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const auth = useAuthStore();
const uiStore = useUiStore();
const deliveryStore = useDeliveryStore();
const couriers = useCouriers(() => tenantStore.slug ?? '');

/** Ручную коррекцию рейтинга меняет только владелец (backend: PATCH @Roles(TENANT_OWNER)).
 *  K1: block/unblock — тоже только TENANT_OWNER; approve/reject — OWNER+MANAGER. */
const isOwner = computed(() => auth.role === 'tenant_owner');

/** K1: вкладки допуска. «Заблокированные» объединяют BLOCKED и REJECTED
 *  (обе — отрицательные решения с причиной в blockedReason). */
type ApprovalTab = 'pending' | 'approved' | 'blocked';
const activeTab = ref<ApprovalTab>('pending');

const TABS: Array<{ value: ApprovalTab; label: string }> = [
  { value: 'pending', label: 'Заявки' },
  { value: 'approved', label: 'Активные' },
  { value: 'blocked', label: 'Заблокированные' },
];

const APPROVAL_META: Record<CourierApproval, { label: string; tone: BadgeTone }> = {
  pending: { label: 'Заявка', tone: 'warning' },
  approved: { label: 'Допущен', tone: 'success' },
  rejected: { label: 'Отклонён', tone: 'danger' },
  blocked: { label: 'Заблокирован', tone: 'danger' },
};

const TRANSPORT_LABEL: Record<CourierTransport, string> = {
  foot: 'Пешком',
  bicycle: 'Велосипед',
  car: 'Автомобиль',
};

const columns: TableColumn[] = [
  { key: 'name', label: 'Курьер' },
  { key: 'phone', label: 'Телефон' },
  { key: 'status', label: 'Статус' },
  { key: 'approval', label: 'Допуск' },
  { key: 'transport', label: 'Транспорт' },
  { key: 'ready', label: 'Готовность' },
  { key: 'zone', label: 'Зона' },
  { key: 'activeOrders', label: 'Активные заказы' },
  { key: 'rating', label: 'Рейтинг' },
  { key: 'actions', label: 'Действия' },
];

onMounted(() => {
  if (tenantStore.slug) {
    void couriers.load();
  }
});

function inTab(courier: Courier, tab: ApprovalTab): boolean {
  if (tab === 'pending') return courier.approval === 'pending';
  if (tab === 'approved') return courier.approval === 'approved';
  return courier.approval === 'blocked' || courier.approval === 'rejected';
}

const tabCounts = computed<Record<ApprovalTab, number>>(() => ({
  pending: couriers.couriers.value.filter((c) => c.approval === 'pending').length,
  approved: couriers.couriers.value.filter((c) => c.approval === 'approved').length,
  blocked: couriers.couriers.value.filter((c) => c.approval === 'blocked' || c.approval === 'rejected').length,
}));

const rows = computed<Array<Record<string, unknown>>>(() =>
  couriers.couriers.value
    .filter((courier) => inTab(courier, activeTab.value))
    .map((courier) => ({
      id: courier.id,
      name: courier.name,
      phone: courier.phone ?? '—',
      courier,
      activeOrders: courier.activeOrders,
      rating: '',
    })),
);

/** K1: карта зон — зона доставки тенанта (настройки) + рабочие зоны курьеров. */
const tenantPolygon = computed(() => tenantStore.current?.deliveryZones?.[0]?.polygon ?? null);
const courierZones = computed<ZonePolygonEntry[]>(() =>
  couriers.couriers.value
    .filter((courier) => courier.workZone !== null)
    .map((courier) => ({ id: courier.id, name: courier.name, polygon: courier.workZone! })),
);

/** Черновики inline-полей рейтинга (owner): id курьера → введённое значение.
 *  v-model на input[type=number] приводит значение к числу — храним оба типа. */
const ratingDrafts = ref<Record<string, string | number>>({});
const ratingSaving = ref<Record<string, boolean>>({});

/** K1: решение с причиной (reject/block) — модалка. */
const reasonDialog = ref<{ courierId: string; name: string; action: 'reject' | 'block' } | null>(null);
const reasonDraft = ref('');
const deciding = ref<Record<string, boolean>>({});

function reviewsWord(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'оценка';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 20 || mod100 >= 40)) return 'оценки';
  return 'оценок';
}

function ratingLabel(courier: Courier): string {
  if (courier.rating === null) return 'Не оценён';
  const suffix = courier.ratingOverride !== null ? ' · вручную' : '';
  return `${courier.rating.toFixed(1)} ★ · ${courier.ratingCount} ${reviewsWord(courier.ratingCount)}${suffix}`;
}

function zoneLabel(courier: Courier): string {
  if (!courier.workZone) return 'Не задана';
  return courier.zoneUpdatedAt ? `Задана · ${new Date(courier.zoneUpdatedAt).toLocaleDateString('ru-RU')}` : 'Задана';
}

function reasonText(courier: Courier): string | null {
  return courier.blockedReason ? `Причина: ${courier.blockedReason}` : null;
}

async function saveRating(courier: Courier): Promise<void> {
  const draft = ratingDrafts.value[courier.id];
  const raw = draft === undefined || draft === null ? '' : String(draft).trim().replace(',', '.');
  const value = Number(raw);
  if (raw === '' || !Number.isFinite(value) || value < 0 || value > 5) {
    uiStore.addToast('Рейтинг должен быть числом от 0.0 до 5.0', 'danger');
    return;
  }
  ratingSaving.value[courier.id] = true;
  const updated = await deliveryStore.setCourierRating(tenantStore.slug ?? '', courier.id, Math.round(value * 100));
  ratingSaving.value[courier.id] = false;
  if (updated) {
    ratingDrafts.value[courier.id] = updated.rating?.toFixed(1) ?? '';
    uiStore.addToast('Рейтинг обновлён', 'success');
  } else {
    uiStore.addToast(deliveryStore.error ?? 'Не удалось обновить рейтинг', 'danger');
  }
}

async function resetRating(courier: Courier): Promise<void> {
  ratingSaving.value[courier.id] = true;
  const updated = await deliveryStore.setCourierRating(tenantStore.slug ?? '', courier.id, null);
  ratingSaving.value[courier.id] = false;
  if (updated) {
    ratingDrafts.value[courier.id] = '';
    uiStore.addToast('Коррекция снята — рейтинг по оценкам клиентов', 'success');
  } else {
    uiStore.addToast(deliveryStore.error ?? 'Не удалось сбросить коррекцию', 'danger');
  }
}

/** K1: approve/unblock — без причины (причина опциональна и не запрашивается). */
async function decideDirect(courier: Courier, action: CourierDecisionAction): Promise<void> {
  deciding.value[courier.id] = true;
  const updated = await deliveryStore.decideCourier(tenantStore.slug ?? '', courier.id, action);
  deciding.value[courier.id] = false;
  if (updated) {
    uiStore.addToast(DECISION_SUCCESS[action], 'success');
  } else {
    uiStore.addToast(deliveryStore.error ?? 'Не удалось применить решение', 'danger');
  }
}

const DECISION_SUCCESS: Record<CourierDecisionAction, string> = {
  approve: 'Курьер допущен',
  reject: 'Заявка отклонена',
  block: 'Курьер заблокирован',
  unblock: 'Блокировка снята',
};

/** K1: reject/block требуют причину (backend 422 без неё) — открываем модалку. */
function openReasonDialog(courier: Courier, action: 'reject' | 'block'): void {
  reasonDialog.value = { courierId: courier.id, name: courier.name, action };
  reasonDraft.value = '';
}

async function confirmDecision(): Promise<void> {
  const dialog = reasonDialog.value;
  if (!dialog) return;
  const reason = reasonDraft.value.trim();
  if (!reason) {
    uiStore.addToast('Причина обязательна', 'danger');
    return;
  }
  deciding.value[dialog.courierId] = true;
  const updated = await deliveryStore.decideCourier(tenantStore.slug ?? '', dialog.courierId, dialog.action, reason);
  deciding.value[dialog.courierId] = false;
  if (updated) {
    uiStore.addToast(DECISION_SUCCESS[dialog.action], 'success');
    reasonDialog.value = null;
  } else {
    uiStore.addToast(deliveryStore.error ?? 'Не удалось применить решение', 'danger');
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Курьеры</h1>

    <!-- K1: вкладки допуска. -->
    <div class="flex gap-1 border-b border-line" role="tablist" data-testid="couriers-tabs">
      <button
        v-for="tab in TABS"
        :key="tab.value"
        type="button"
        role="tab"
        class="px-3 py-2 text-sm font-medium"
        :class="activeTab === tab.value ? 'border-b-2 border-brand text-brand' : 'text-ink-3'"
        :data-testid="`couriers-tab-${tab.value}`"
        @click="activeTab = tab.value"
      >
        {{ tab.label }} ({{ tabCounts[tab.value] }})
      </button>
    </div>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="couriers-table">
      <template #cell-status="{ row }">
        <AppBadge
          :label="couriers.meta[(row['courier'] as Courier).status].label"
          :tone="couriers.meta[(row['courier'] as Courier).status].tone"
        />
      </template>

      <template #cell-approval="{ row }">
        <div class="flex flex-col gap-1" :data-testid="`approval-cell-${(row['courier'] as Courier).id}`">
          <AppBadge
            :label="APPROVAL_META[(row['courier'] as Courier).approval].label"
            :tone="APPROVAL_META[(row['courier'] as Courier).approval].tone"
          />
          <span
            v-if="reasonText(row['courier'] as Courier)"
            class="text-xs text-ink-3"
            :data-testid="`approval-reason-${(row['courier'] as Courier).id}`"
          >
            {{ reasonText(row['courier'] as Courier) }}
          </span>
        </div>
      </template>

      <template #cell-transport="{ row }">
        <span data-testid="transport-cell">{{ TRANSPORT_LABEL[(row['courier'] as Courier).transportType] }}</span>
      </template>

      <template #cell-ready="{ row }">
        <AppBadge
          :label="(row['courier'] as Courier).workReady ? 'Готов' : 'Не готов'"
          :tone="(row['courier'] as Courier).workReady ? 'success' : 'neutral'"
        />
      </template>

      <template #cell-zone="{ row }">
        <span data-testid="zone-cell">{{ zoneLabel(row['courier'] as Courier) }}</span>
      </template>

      <template #cell-rating="{ row }">
        <div class="flex flex-col gap-1" :data-testid="`rating-cell-${(row['courier'] as Courier).id}`">
          <span class="text-sm" data-testid="rating-display">{{ ratingLabel(row['courier'] as Courier) }}</span>

          <div v-if="isOwner" class="flex items-center gap-1">
            <input
              v-model="ratingDrafts[(row['courier'] as Courier).id]"
              type="number"
              min="0"
              max="5"
              step="0.1"
              class="w-20 rounded border border-line px-2 py-1 text-sm"
              :placeholder="(row['courier'] as Courier).rating?.toFixed(1) ?? '0.0–5.0'"
              :data-testid="`rating-input-${(row['courier'] as Courier).id}`"
              @keydown.enter.prevent="saveRating(row['courier'] as Courier)"
            />
            <button
              type="button"
              class="rounded bg-brand px-2 py-1 text-xs text-white disabled:opacity-50"
              :disabled="ratingSaving[(row['courier'] as Courier).id]"
              :data-testid="`rating-save-${(row['courier'] as Courier).id}`"
              @click="saveRating(row['courier'] as Courier)"
            >
              Сохранить
            </button>
            <button
              v-if="(row['courier'] as Courier).ratingOverride !== null"
              type="button"
              class="rounded border border-line px-2 py-1 text-xs disabled:opacity-50"
              :disabled="ratingSaving[(row['courier'] as Courier).id]"
              :data-testid="`rating-reset-${(row['courier'] as Courier).id}`"
              @click="resetRating(row['courier'] as Courier)"
            >
              Сбросить
            </button>
          </div>
        </div>
      </template>

      <template #cell-actions="{ row }">
        <div class="flex flex-wrap items-center gap-1" :data-testid="`actions-cell-${(row['courier'] as Courier).id}`">
          <!-- approve/reject — OWNER+MANAGER (backend CourierDirectoryController). -->
          <button
            v-if="(row['courier'] as Courier).approval === 'pending'"
            type="button"
            class="rounded bg-success px-2 py-1 text-xs text-white disabled:opacity-50"
            :disabled="deciding[(row['courier'] as Courier).id]"
            :data-testid="`courier-approve-${(row['courier'] as Courier).id}`"
            @click="decideDirect(row['courier'] as Courier, 'approve')"
          >
            Одобрить
          </button>
          <button
            v-if="(row['courier'] as Courier).approval === 'pending'"
            type="button"
            class="rounded border border-danger px-2 py-1 text-xs text-danger disabled:opacity-50"
            :disabled="deciding[(row['courier'] as Courier).id]"
            :data-testid="`courier-reject-${(row['courier'] as Courier).id}`"
            @click="openReasonDialog(row['courier'] as Courier, 'reject')"
          >
            Отклонить
          </button>
          <!-- block/unblock — только TENANT_OWNER. -->
          <button
            v-if="isOwner && (row['courier'] as Courier).approval === 'approved'"
            type="button"
            class="rounded border border-danger px-2 py-1 text-xs text-danger disabled:opacity-50"
            :disabled="deciding[(row['courier'] as Courier).id]"
            :data-testid="`courier-block-${(row['courier'] as Courier).id}`"
            @click="openReasonDialog(row['courier'] as Courier, 'block')"
          >
            Заблокировать
          </button>
          <button
            v-if="isOwner && (row['courier'] as Courier).approval === 'blocked'"
            type="button"
            class="rounded bg-success px-2 py-1 text-xs text-white disabled:opacity-50"
            :disabled="deciding[(row['courier'] as Courier).id]"
            :data-testid="`courier-unblock-${(row['courier'] as Courier).id}`"
            @click="decideDirect(row['courier'] as Courier, 'unblock')"
          >
            Разблокировать
          </button>
          <span
            v-if="(row['courier'] as Courier).approval === 'rejected'"
            class="text-xs text-ink-3"
          >
            Отклонён — повторное решение недоступно
          </span>
        </div>
      </template>
    </AppTable>

    <!-- K1: карта рабочих зон курьеров и зоны доставки точки. -->
    <CourierZonesMap :tenant-polygon="tenantPolygon" :courier-zones="courierZones" />

    <!-- K1: причина отказа/блокировки (backend 422 без причины). -->
    <AppModal :open="reasonDialog !== null" :title="reasonDialog?.action === 'block' ? 'Блокировка курьера' : 'Отклонение заявки'" @close="reasonDialog = null">
      <p v-if="reasonDialog" class="text-sm text-ink-2">
        {{ reasonDialog.name }} — укажите причину (она будет видна в списке курьеров).
      </p>
      <AppInput
        v-model="reasonDraft"
        label="Причина"
        placeholder="Например: систематические опоздания"
        test-id="courier-reason-input"
        class="mt-3"
      />
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="btn btn-ghost btn-sm" data-testid="courier-reason-cancel" @click="reasonDialog = null">
          Отмена
        </button>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          :disabled="deciding[reasonDialog?.courierId ?? '']"
          data-testid="courier-reason-confirm"
          @click="confirmDecision"
        >
          {{ reasonDialog?.action === 'block' ? 'Заблокировать' : 'Отклонить' }}
        </button>
      </div>
    </AppModal>
  </div>
</template>