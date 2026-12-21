<script setup lang="ts">
/**
 * R1.1b: лента курьера — свои задания + свободные WAITING, accept и цепочка
 * статусов backend (ASSIGNED→PICKED_UP→DELIVERING→DELIVERED), блок заработка.
 * Realtime (/staff, delivery:*) — перезагрузка ленты по событиям.
 */
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { COURIER_NEXT_STATUS } from '../../services/api/mappers';
import { useCourierStore } from '../../stores/courier';
import { useRealtimeStore } from '../../stores/realtime';
import { formatMoney } from '../../utils/money';
import type { CourierTask, CourierTaskStatus } from '../../types/domains/delivery';

definePageMeta({ layout: 'courier', middleware: ['rbac'], rbac: ['courier'] });

const courier = useCourierStore();
const realtime = useRealtimeStore();

const fromDate = ref('');
const toDate = ref('');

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

/** Разбивка заработка по своим доставленным заданиям из ленты (агрегат — с backend). */
const ownDeliveries = computed(() => courier.tasks.filter((task) => task.status === 'delivered'));

let offRealtime: (() => void) | null = null;

async function reload(): Promise<void> {
  await Promise.all([courier.loadTasks(), courier.loadEarnings(fromDate.value || undefined, toDate.value || undefined)]);
}

onMounted(async () => {
  await reload().catch(() => undefined);
  offRealtime = realtime.on((event) => {
    if (event.startsWith('delivery:') || event.startsWith('order:')) {
      void reload().catch(() => undefined);
    }
  });
});

onBeforeUnmount(() => {
  offRealtime?.();
});

async function onAccept(task: CourierTask): Promise<void> {
  // F7 (C3): ошибка показана стором (error + тост); при неудаче лента уже
  // перезагружена (409) — просто выходим.
  const accepted = await courier.accept(task.deliveryId);
  if (!accepted) return;
  await courier.loadEarnings(fromDate.value || undefined, toDate.value || undefined).catch(() => undefined);
}

async function onAdvance(task: CourierTask): Promise<void> {
  const updated = await courier.advance(task.deliveryId);
  if (!updated) return;
  if (task.status === 'delivering') {
    await courier.loadEarnings(fromDate.value || undefined, toDate.value || undefined).catch(() => undefined);
  }
}

async function onRefreshEarnings(): Promise<void> {
  await courier.loadEarnings(fromDate.value || undefined, toDate.value || undefined).catch(() => undefined);
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-ink-1">Мои доставки</h1>

    <p v-if="courier.error" class="mt-3 text-sm text-danger" data-testid="courier-error">{{ courier.error }}</p>
    <p v-else-if="courier.loading" class="mt-3 text-sm text-ink-3">Загрузка…</p>

    <ul v-if="courier.tasks.length > 0" class="mt-4 flex flex-col gap-3" data-testid="courier-feed">
      <li
        v-for="task in courier.tasks"
        :key="task.deliveryId"
        class="card flex flex-col gap-2 p-4"
        :data-testid="`courier-card-${task.deliveryId}`"
      >
        <div class="flex items-center gap-2">
          <AppBadge :label="STATUS_LABELS[task.status]" :tone="task.status === 'delivered' ? 'success' : task.status === 'waiting' ? 'neutral' : 'info'" />
          <span class="text-sm font-medium text-ink-1">{{ task.addressText ?? 'Адрес не указан' }}</span>
        </div>
        <p class="text-sm text-ink-2">
          Сумма заказа: {{ formatMoney(task.amount) }} · Тариф: {{ formatMoney(task.tariff) }}
        </p>
        <p v-if="task.customerName" class="text-sm text-ink-2">
          Клиент: {{ task.customerName }}
          <a v-if="task.customerPhone" :href="`tel:${task.customerPhone}`" class="text-brand">{{ task.customerPhone }}</a>
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-if="task.status === 'waiting'"
            type="button"
            class="btn btn-primary btn-sm"
            :data-testid="`courier-accept-${task.deliveryId}`"
            @click="onAccept(task)"
          >
            Принять
          </button>
          <button
            v-else-if="COURIER_NEXT_STATUS[task.status]"
            type="button"
            class="btn btn-secondary btn-sm"
            :data-testid="`courier-status-${task.deliveryId}`"
            @click="onAdvance(task)"
          >
            {{ NEXT_LABELS[task.status] }}
          </button>
          <NuxtLink :to="`/courier/delivery/${task.deliveryId}`" class="btn btn-ghost btn-sm">Подробнее</NuxtLink>
        </div>
      </li>
    </ul>
    <p v-else-if="!courier.loading" class="mt-4 text-sm text-ink-3">Заданий пока нет.</p>

    <section id="earnings" class="card mt-6 p-4" data-testid="courier-earnings">
      <h2 class="text-base font-semibold text-ink-1">Заработок</h2>
      <div v-if="courier.earnings" class="mt-2 flex flex-col gap-1 text-sm text-ink-2">
        <p>
          Доставок: {{ courier.earnings.deliveriesCount }} · Тарифы: {{ formatMoney(courier.earnings.totalTariff) }} ·
          Чаевые: {{ formatMoney(courier.earnings.totalTips) }}
        </p>
        <p class="font-medium text-ink-1">Итого: {{ formatMoney(courier.earnings.total) }}</p>
        <p class="text-xs text-ink-3">
          Период: {{ courier.earnings.period.from }} — {{ courier.earnings.period.to }}
        </p>
        <div v-if="ownDeliveries.length" class="mt-1 flex flex-col gap-1" data-testid="courier-earnings-detail">
          <p class="text-xs font-medium text-ink-3">По доставкам:</p>
          <p
            v-for="task in ownDeliveries"
            :key="task.deliveryId"
            class="flex items-center justify-between gap-2 text-xs text-ink-2"
            :data-testid="`courier-earnings-row-${task.deliveryId}`"
          >
            <span class="truncate">{{ task.addressText ?? task.deliveryId }}</span>
            <span>{{ formatMoney(task.tariff) }}</span>
          </p>
        </div>
      </div>
      <div class="mt-3 flex flex-wrap items-end gap-2">
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium text-ink-2">С</span>
          <input v-model="fromDate" type="date" data-testid="courier-earnings-from" class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium text-ink-2">По</span>
          <input v-model="toDate" type="date" data-testid="courier-earnings-to" class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand" />
        </label>
        <button type="button" class="btn btn-secondary btn-sm" data-testid="courier-earnings-refresh" @click="onRefreshEarnings">
          Показать
        </button>
      </div>
    </section>
  </div>
</template>
