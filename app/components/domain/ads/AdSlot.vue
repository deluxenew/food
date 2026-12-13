<template>
  <div class="flex flex-col gap-2" data-testid="ad-slot">
    <AdTracker
      v-for="campaign in campaigns"
      :key="campaign.id"
      :campaign-id="campaign.id"
      :tenant-slug="tenantSlug"
      :slot-type="slotType"
    >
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
      <MyHome3DTeaser
        v-else
        :campaign="campaign"
        :tenant-slug="tenantSlug"
        :slot-type="slotType"
      />
    </AdTracker>
  </div>
</template>

<script setup lang="ts">
import { useAds } from '../../../composables/useAds';
import { slotCampaignKey } from '../../../stores/domain/ads';
import type { AdSlotType } from '../../../types/domains/ads';

const props = defineProps<{
  tenantSlug: string;
  slotType: AdSlotType;
}>();

const ads = useAds();

/**
 * Список именно своего слота: слоты витрины больше не затирают друг друга
 * (раньше каждый AdSlot писал в общий store.campaigns).
 */
const campaigns = computed(
  () => ads.store.slotCampaigns[slotCampaignKey(props.tenantSlug, props.slotType)] ?? [],
);

onMounted(async () => {
  await ads.loadSlot(props.tenantSlug, props.slotType);
});

function onClick(campaignId: string): void {
  void ads.trackClick(props.tenantSlug, props.slotType, campaignId);
}
</script>
