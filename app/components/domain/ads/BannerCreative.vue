<template>
  <div class="rounded-card bg-accent/30 border border-line p-4" data-testid="banner-creative">
    <div class="flex items-center justify-between gap-3">
      <div>
        <p class="text-sm font-semibold text-ink-1">{{ creative.title }}</p>
        <p v-if="creative.description" class="mt-0.5 text-xs text-ink-2">{{ creative.description }}</p>
      </div>
      <a
        v-if="creative.targetUrl"
        :href="creative.targetUrl"
        class="btn btn-primary btn-sm shrink-0"
        @click="emit('click', creative.id)"
      >
        Подробнее
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AdCreative } from '../../../types/domains/ads';

defineProps<{
  creative: AdCreative;
}>();

const emit = defineEmits<{
  click: [campaignId: string];
}>();
</script>