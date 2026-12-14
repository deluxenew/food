<template>
  <div class="flex flex-col gap-3">
    <StationSelector :active="station" @select="onStationSelect" />

    <AppSkeleton v-if="loading" :lines="4" :height="64" />

    <AppEmptyState v-else-if="items.length === 0" title="Очередь пуста" description="Новые заказы появятся здесь." />

    <div v-else class="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <QueueItemCard v-for="item in items" :key="item.id" :item="item" @status-change="onStatusChange" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useQueue } from '../../../composables/domain/queue/useQueue';
import { useRealtimeStore } from '../../../stores/realtime';
import { useUiStore } from '../../../stores/ui';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';

const props = defineProps<{
  tenantSlug: string;
}>();

const queue = useQueue(() => props.tenantSlug);
const realtime = useRealtimeStore();
const uiStore = useUiStore();

const items = computed(() => queue.items.value);
const station = computed(() => queue.station.value);
const loading = computed(() => queue.loading.value);

let offRealtime: (() => void) | null = null;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

onMounted(() => {
  void queue.load();
  // Realtime: queue:updated — доска обновляется без polling. Очередь может
  // меняться пачками (несколько заказов за раз) — debounce 300ms, чтобы
  // не спамить REST на серию событий. В mock-режиме сокета нет — событий не будет.
  offRealtime = realtime.on((event) => {
    if (event !== 'queue:updated') return;
    if (reloadTimer) clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      void queue.load();
    }, 300);
  });
});

onBeforeUnmount(() => {
  offRealtime?.();
  offRealtime = null;
  if (reloadTimer) clearTimeout(reloadTimer);
});

function onStationSelect(next: KitchenStation | null): void {
  queue.setStation(next);
  void queue.load(next ?? undefined);
}

async function onStatusChange(item: QueueItem, status: QueueItemStatus): Promise<void> {
  await queue.store.updateStatus(item, status);
  uiStore.addToast('Статус заказа обновлён', 'success');
}
</script>