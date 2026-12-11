<template>
  <div class="space-y-2" aria-hidden="true">
    <div
      v-for="i in lines"
      :key="i"
      class="animate-pulse rounded bg-surface-3"
      :style="{ height: `${height}px`, width: i === lines ? '70%' : '100%' }"
    />
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    lines?: number;
    height?: number;
  }>(),
  { lines: 3, height: 16 },
);
</script>