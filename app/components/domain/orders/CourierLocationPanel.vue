<template>
  <section v-if="location" class="rounded-lg border border-line p-3" data-testid="courier-location-panel">
    <h2 class="text-sm font-semibold text-ink-1">Курьер на карте</h2>
    <!-- Схематичная карта без внешних картографических зависимостей:
         координаты из зоны доставки демо-тенанта проецируются в прямоугольник. -->
    <div class="relative mt-2 h-36 overflow-hidden rounded-lg bg-brand-soft" data-testid="courier-location-map">
      <div class="absolute inset-0 opacity-30" style="background-image: linear-gradient(#c9b9a8 1px, transparent 1px), linear-gradient(90deg, #c9b9a8 1px, transparent 1px); background-size: 24px 24px"></div>
      <span
        class="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow-md"
        :style="{ left: `${left}%`, top: `${top}%` }"
        data-testid="courier-location-marker"
        aria-label="Позиция курьера"
      ></span>
    </div>
    <p class="mt-2 text-xs text-ink-3" data-testid="courier-location-coords">
      {{ location.lat.toFixed(5) }}, {{ location.lon.toFixed(5) }} · обновлено {{ updatedText }}
    </p>
  </section>
  <p v-else class="text-sm text-ink-3" data-testid="courier-location-empty">
    Курьер ещё не передал геопозицию.
  </p>
</template>

<script setup lang="ts">
/** R1.1d: схема карты с точкой курьера (realtime + первичный REST-ответ). */
import { computed } from 'vue';
import type { CourierLocation } from '../../../types/domains/delivery';

const props = defineProps<{ location: CourierLocation | null; now?: Date }>();

const BAR = { latMin: 55.7, latMax: 55.78, lonMin: 37.5, lonMax: 37.62 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const left = computed(() => {
  if (!props.location) return 50;
  return clamp(((props.location.lon - BAR.lonMin) / (BAR.lonMax - BAR.lonMin)) * 100, 4, 96);
});
const top = computed(() => {
  if (!props.location) return 50;
  // Широта растёт снизу вверх — инвертируем ось экрана.
  return clamp((1 - (props.location.lat - BAR.latMin) / (BAR.latMax - BAR.latMin)) * 100, 4, 96);
});
const updatedText = computed(() => {
  if (!props.location) return '';
  const seconds = Math.max(0, Math.round(((props.now ?? new Date()).getTime() - Date.parse(props.location.recordedAt)) / 1000));
  if (seconds < 60) return `${seconds} с назад`;
  return `${Math.round(seconds / 60)} мин назад`;
});
</script>
