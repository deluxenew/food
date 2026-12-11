<template>
  <div class="flex flex-col items-center gap-2 rounded-card border border-dashed border-line p-8 text-center">
    <p class="text-sm font-medium text-ink-1">{{ title }}</p>
    <p v-if="description" class="text-sm text-ink-3">{{ description }}</p>
    <slot name="action" />
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string;
  description?: string;
}>();
</script>