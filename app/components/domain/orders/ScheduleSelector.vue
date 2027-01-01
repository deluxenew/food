<template>
  <div class="flex flex-col gap-1 text-sm" data-testid="schedule-selector">
    <span class="font-medium text-ink-2">Когда получить заказ</span>
    <div class="flex flex-wrap gap-2" role="group" aria-label="Время получения заказа">
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        class="btn btn-sm"
        :class="model === option.scheduledAt ? 'btn-primary' : 'btn-secondary'"
        :aria-pressed="model === option.scheduledAt"
        :data-testid="`schedule-${option.id}`"
        @click="model = option.scheduledAt"
      >
        {{ option.label }}
      </button>
    </div>
    <span v-if="model" class="text-xs text-ink-3">
      Заказ будет готов ко времени: {{ formatScheduledAt(model) }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { buildScheduleOptions, type ScheduleOption } from '../../../utils/schedule';

/**
 * Предзаказ ко времени: пресеты «как можно скорее» / +30 мин / +1 ч / +2 ч / +4 ч.
 * Модель — ISO-8601 UTC (null — «как можно скорее», scheduledAt не отправляется).
 */
const model = defineModel<string | null>({ default: null });

const options: ScheduleOption[] = buildScheduleOptions();

function formatScheduledAt(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}
</script>