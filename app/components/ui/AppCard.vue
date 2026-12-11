<template>
  <div class="card p-4">
    <div v-if="title" class="mb-3 flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold text-ink-1">{{ title }}</h3>
      <slot name="action" />
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title?: string;
}>();
</script>