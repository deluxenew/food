<template>
  <span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium" :class="toneClass">
    {{ label }}
  </span>
</template>

<script setup lang="ts">
import type { BadgeTone } from '../../types/common';

const props = withDefaults(
  defineProps<{
    label: string;
    tone?: BadgeTone;
  }>(),
  { tone: 'neutral' },
);

const toneClass = computed(() => {
  const map: Record<BadgeTone, string> = {
    neutral: 'bg-surface-3 text-ink-2',
    info: 'bg-info-soft text-info',
    success: 'bg-success-soft text-success',
    warning: 'bg-warning-soft text-warning',
    danger: 'bg-danger-soft text-danger',
  };
  return map[props.tone];
});
</script>