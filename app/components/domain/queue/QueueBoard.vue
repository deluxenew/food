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
import { useUiStore } from '../../../stores/ui';
import type { KitchenStation, QueueItem, QueueItemStatus } from '../../../types/domains/queue';

const props = defineProps<{
  tenantSlug: string;
}>();

const queue = useQueue(props.tenantSlug);
const uiStore = useUiStore();

const items = computed(() => queue.items.value);
const station = computed(() => queue.station.value);
const loading = computed(() => queue.loading.value);

onMounted(() => {
  void queue.load();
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