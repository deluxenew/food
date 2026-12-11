/** Реклама: загрузка слотов и трекинг impression/click. */

import { useAdsStore } from '../stores/domain/ads';
import type { AdCampaign, AdSlotType } from '../types/domains/ads';

export function useAds() {
  const store = useAdsStore();

  /** Загрузить кампании слота витрины (banner / popup / promo_teaser). */
  function loadSlot(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
    return store.loadSlotCampaigns(tenantSlug, slot);
  }

  function trackImpression(campaignId: string): Promise<void> {
    return store.recordImpression(campaignId);
  }

  function trackClick(campaignId: string): Promise<void> {
    return store.recordClick(campaignId);
  }

  return {
    store,
    campaigns: computed(() => store.campaigns),
    activeCampaigns: computed(() => store.activeCampaigns),
    myHome3dCampaign: computed(() => store.myHome3dCampaign),
    loadSlot,
    trackImpression,
    trackClick,
  };
}