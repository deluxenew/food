<template>
  <div class="flex flex-col gap-2" data-testid="ad-slot">
    <AdTracker v-for="campaign in campaigns" :key="campaign.id" :campaign-id="campaign.id">
      <BannerCreative
        v-if="campaign.creative.type === 'banner'"
        :creative="campaign.creative"
        @click="onClick"
      />
      <PopupCreative
        v-else-if="campaign.creative.type === 'popup'"
        :creative="campaign.creative"
        @click="onClick"
      />
      <MyHome3DTeaser v-else :campaign="campaign" />
    </AdTracker>
  </div>
</template>

<script setup lang="ts">
import { useAds } from '../../../composables/useAds';
import type { AdSlotType } from '../../../types/domains/ads';

const props = defineProps<{
  tenantSlug: string;
  slotType: AdSlotType;
}>();

const ads = useAds();
const campaigns = computed(() => ads.campaigns.value);

onMounted(async () => {
  const loaded = await ads.loadSlot(props.tenantSlug, props.slotType);
  // Кладем в store, чтобы трекинг работал через единый store.
  ads.store.campaigns = loaded;
});

function onClick(campaignId: string): void {
  void ads.trackClick(campaignId);
}
</script>