<template>
  <div ref="root" class="contents" data-testid="ad-tracker">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useAdTracking } from '../../../composables/domain/ads/useAdTracking';
import { observeVisibility } from '../../../utils/visibility';
import type { AdSlotType } from '../../../types/domains/ads';

/**
 * Обёртка: фиксирует impression только когда креатив реально виден
 * (доля пересечения >= 0.5 непрерывно >= 1000 мс), а не сразу при монтировании.
 */
const props = defineProps<{
  campaignId: string;
  tenantSlug: string;
  slotType: AdSlotType;
}>();

const tracking = useAdTracking();
const root = ref<HTMLElement | null>(null);

let stopObserving: (() => void) | null = null;

onMounted(() => {
  const el = root.value;
  if (!el) return;
  stopObserving = observeVisibility(el, {
    threshold: 0.5,
    minVisibleMs: 1000,
    onVisible: () => void tracking.trackImpression(props.tenantSlug, props.slotType, props.campaignId),
  });
});

onBeforeUnmount(() => {
  stopObserving?.();
  stopObserving = null;
});
</script>
