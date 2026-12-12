<template>
  <div class="card card-hover animate-fade-up p-4" data-testid="metric-card">
    <p class="text-xs text-ink-3">{{ label }}</p>
    <p class="mt-1 text-xl font-semibold text-ink-1">{{ value }}</p>
    <p v-if="delta !== null" class="mt-1 text-xs" :class="delta >= 0 ? 'text-success' : 'text-danger'">
      {{ delta >= 0 ? '▲' : '▼' }} {{ Math.abs(delta) }}% к прошлому периоду
    </p>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string;
    value: string | number;
    delta?: number | null;
  }>(),
  { delta: null },
);
</script>