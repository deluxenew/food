<template>
  <div class="card flex flex-col gap-2 p-3" data-testid="queue-item">
    <div class="flex items-center justify-between gap-2">
      <span class="text-sm font-semibold text-ink-1">Заказ №{{ item.orderNumber }}</span>
      <AppBadge :label="statusMeta.label" :tone="statusMeta.tone" />
    </div>
    <p class="text-xs text-ink-2">{{ item.itemsSummary }}</p>
    <p v-if="item.note" class="text-xs text-warning">Заметка: {{ item.note }}</p>
    <p class="text-xs text-ink-3">Принят {{ fromNow(item.placedAt) }} · станция: {{ STATION_META[item.station].label }}</p>

    <div class="mt-1 flex gap-1">
      <AppButton
        v-if="item.status === 'waiting'"
        size="sm"
        data-testid="queue-start"
        @click="emit('statusChange', item, 'preparing')"
      >
        Начать
      </AppButton>
      <AppButton
        v-if="item.status === 'preparing'"
        size="sm"
        data-testid="queue-ready"
        @click="emit('statusChange', item, 'ready')"
      >
        Готов
      </AppButton>
      <AppButton
        v-if="item.status === 'ready'"
        size="sm"
        variant="secondary"
        data-testid="queue-served"
        @click="emit('statusChange', item, 'served')"
      >
        Выдан
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { STATION_META } from '../../../composables/domain/queue/useKitchenStation';
import { fromNow } from '../../../utils/dates';
import type { BadgeTone } from '../../../types/common';
import type { QueueItem, QueueItemStatus } from '../../../types/domains/queue';

const props = defineProps<{
  item: QueueItem;
}>();

const emit = defineEmits<{
  statusChange: [item: QueueItem, status: QueueItemStatus];
}>();

const statusMeta = computed<{ label: string; tone: BadgeTone }>(() => {
  const map: Record<QueueItemStatus, { label: string; tone: BadgeTone }> = {
    waiting: { label: 'Ожидает', tone: 'neutral' },
    preparing: { label: 'Готовится', tone: 'warning' },
    ready: { label: 'Готов', tone: 'success' },
    served: { label: 'Выдан', tone: 'info' },
  };
  return map[props.item.status];
});
</script>