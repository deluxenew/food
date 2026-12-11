<template>
  <div class="contents" data-testid="ad-tracker">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useAdTracking } from '../../../composables/domain/ads/useAdTracking';

/** Обёртка: фиксирует impression при появлении креатива. */
const props = defineProps<{
  campaignId: string;
}>();

const tracking = useAdTracking();

onMounted(() => {
  void tracking.trackImpression(props.campaignId);
});
</script>