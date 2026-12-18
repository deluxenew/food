<script setup lang="ts">
/**
 * R1.1b: деталь назначения курьера — поля заказа, история статусов,
 * действия цепочки (accept/advance). Чужая доставка → ошибка 404 из API.
 */
import { computed, onMounted } from 'vue';
import { COURIER_NEXT_STATUS } from '../../../services/api/mappers';
import { useCourierStore } from '../../../stores/courier';
import { formatMoney } from '../../../utils/money';
import type { CourierTaskStatus } from '../../../types/domains/delivery';

definePageMeta({ layout: 'courier', middleware: ['rbac'], rbac: ['courier'] });

const courier = useCourierStore();
const route = useRoute();
const deliveryId = computed(() => String(route.params.id ?? ''));

const STATUS_LABELS: Record<CourierTaskStatus, string> = {
  waiting: 'Ожидает курьера',
  assigned: 'Назначено',
  picked_up: 'Забрано',
  delivering: 'В пути',
  delivered: 'Доставлено',
  cancelled: 'Отменено',
};

const NEXT_LABELS: Partial<Record<CourierTaskStatus, string>> = {
  assigned: 'Забрал заказ',
  picked_up: 'В пути',
  delivering: 'Доставлено',
};

onMounted(async () => {
  await courier.loadDetail(deliveryId.value).catch(() => undefined);
});

async function onAccept(): Promise<void> {
  await courier.accept(deliveryId.value).catch(() => undefined);
}

async function onAdvance(): Promise<void> {
  await courier.advance(deliveryId.value).catch(() => undefined);
}
</script>

<template>
  <div data-testid="courier-detail">
    <NuxtLink to="/courier" class="text-sm text-brand">← Все задания</NuxtLink>

    <p v-if="courier.error" class="mt-4 text-sm text-danger" data-testid="courier-detail-error">{{ courier.error }}</p>

    <template v-else-if="courier.detail">
      <h1 class="mt-3 text-xl font-semibold text-ink-1">{{ courier.detail.addressText ?? 'Доставка' }}</h1>
      <div class="mt-2 flex items-center gap-2">
        <AppBadge :label="STATUS_LABELS[courier.detail.status]" tone="info" />
      </div>
      <p class="mt-3 text-sm text-ink-2">
        Сумма заказа: {{ formatMoney(courier.detail.amount) }} · Тариф: {{ formatMoney(courier.detail.tariff) }}
      </p>
      <p v-if="courier.detail.customerName" class="mt-1 text-sm text-ink-2">
        Клиент: {{ courier.detail.customerName }}
        <a v-if="courier.detail.customerPhone" :href="`tel:${courier.detail.customerPhone}`" class="text-brand">
          {{ courier.detail.customerPhone }}
        </a>
      </p>

      <div class="mt-4 flex flex-wrap gap-2">
        <button
          v-if="courier.detail.status === 'waiting'"
          type="button"
          class="btn btn-primary btn-sm"
          :data-testid="`courier-accept-${courier.detail.deliveryId}`"
          @click="onAccept"
        >
          Принять
        </button>
        <button
          v-else-if="COURIER_NEXT_STATUS[courier.detail.status]"
          type="button"
          class="btn btn-secondary btn-sm"
          :data-testid="`courier-status-${courier.detail.deliveryId}`"
          @click="onAdvance"
        >
          {{ NEXT_LABELS[courier.detail.status] }}
        </button>
      </div>

      <h2 class="mt-6 text-base font-semibold text-ink-1">История статусов</h2>
      <ol v-if="courier.detail.history?.length" class="mt-2 flex flex-col gap-1 text-sm text-ink-2">
        <li v-for="(entry, i) in courier.detail.history" :key="i">
          {{ STATUS_LABELS[entry.status] }} — {{ new Date(entry.at).toLocaleString('ru-RU') }}
        </li>
      </ol>
    </template>
  </div>
</template>
