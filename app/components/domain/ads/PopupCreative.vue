<template>
  <div class="rounded-card border border-brand bg-brand-soft p-4" data-testid="popup-creative">
    <div class="flex items-start justify-between gap-3">
      <div>
        <p class="text-sm font-semibold text-ink-1">{{ creative.title }}</p>
        <p v-if="creative.description" class="mt-0.5 text-xs text-ink-2">{{ creative.description }}</p>
      </div>
      <a
        v-if="safeTargetUrl"
        :href="safeTargetUrl"
        class="btn btn-primary btn-sm shrink-0"
        @click="emit('click', creative.id)"
      >
        Активировать
      </a>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { AdCreative } from '../../../types/domains/ads';
import { safeExternalUrl } from '../../../utils/safe-url';

const props = defineProps<{
  creative: AdCreative;
}>();

const emit = defineEmits<{
  click: [campaignId: string];
}>();

// S7: targetUrl фильтруется — javascript:/data: не рендерятся (stored XSS).
const safeTargetUrl = computed(() => safeExternalUrl(props.creative.targetUrl));
</script>