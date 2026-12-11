<template>
  <div class="flex flex-wrap gap-1" role="group" aria-label="Станции кухни">
    <button
      type="button"
      class="btn btn-sm"
      :class="active === null ? 'btn-primary' : 'btn-secondary'"
      data-testid="station-all"
      @click="emit('select', null)"
    >
      Все станции
    </button>
    <button
      v-for="station in stations"
      :key="station"
      type="button"
      class="btn btn-sm"
      :class="active === station ? 'btn-primary' : 'btn-secondary'"
      :data-testid="`station-${station}`"
      @click="emit('select', station)"
    >
      {{ STATION_META[station].label }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { STATIONS, STATION_META } from '../../../composables/domain/queue/useKitchenStation';
import type { KitchenStation } from '../../../types/domains/queue';

defineProps<{
  active: KitchenStation | null;
}>();

const emit = defineEmits<{
  select: [station: KitchenStation | null];
}>();

const stations = STATIONS;
</script>