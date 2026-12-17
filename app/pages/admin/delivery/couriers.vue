<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useAuthStore } from '../../../stores/auth';
import { useUiStore } from '../../../stores/ui';
import { useDeliveryStore } from '../../../stores/domain/delivery';
import { useCouriers } from '../../../composables/domain/delivery/useCouriers';
import type { TableColumn } from '../../../types/common';
import type { Courier } from '../../../types/domains/delivery';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const auth = useAuthStore();
const uiStore = useUiStore();
const deliveryStore = useDeliveryStore();
const couriers = useCouriers(() => tenantStore.slug ?? '');

/** Ручную коррекцию рейтинга меняет только владелец (backend: PATCH @Roles(TENANT_OWNER)). */
const isOwner = computed(() => auth.role === 'tenant_owner');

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
    rating: '',
  })),
);

/** Черновики inline-полей рейтинга (owner): id курьера → введённое значение.
 *  v-model на input[type=number] приводит значение к числу — храним оба типа. */
const ratingDrafts = ref<Record<string, string | number>>({});
const ratingSaving = ref<Record<string, boolean>>({});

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
    </AppTable>
  </div>
</template>