<template>
  <div class="rounded-card border border-line bg-surface p-4" data-testid="my-home-3d-teaser">
    <div class="flex items-center gap-3">
      <div class="flex h-12 w-12 items-center justify-center rounded-lg tenant-brand-bg text-xl">🏠</div>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-semibold text-ink-1">{{ creative.title }}</p>
        <p v-if="creative.description" class="truncate text-xs text-ink-2">{{ creative.description }}</p>
      </div>
      <AppButton size="sm" data-testid="my-home-3d-open" @click="openPreview">
        Открыть 3D-превью
      </AppButton>
    </div>

    <AppModal :open="previewOpen" :title="creative.title" @close="previewOpen = false">
      <!-- Lazy-заготовка будущей Three.js-сцены (подключится позже). -->
      <ClientOnly>
        <component :is="lazyScene" />
      </ClientOnly>
    </AppModal>
  </div>
</template>

<script setup lang="ts">
import { useAdTracking } from '../../../composables/domain/ads/useAdTracking';
import type { AdCampaign, AdSlotType } from '../../../types/domains/ads';

const props = defineProps<{
  campaign: AdCampaign;
  /** Слот витрины, который отрендерил тизер (для трекинга click). */
  tenantSlug: string;
  slotType: AdSlotType;
}>();

const tracking = useAdTracking();

// N9-8: reactive — снимок props.campaign.creative устаревал при обновлении
// кампании родителем; computed всегда даёт актуальный creative.
const creative = computed(() => props.campaign.creative);
const previewOpen = ref(false);

// Lazy-компонент: Three.js-сцена будет подключена здесь позже.
const lazyScene = defineAsyncComponent(() => import('./MyHome3DScene.vue'));

function openPreview(): void {
  previewOpen.value = true;
  void tracking.trackClick(props.tenantSlug, props.slotType, props.campaign.id);
}
</script>