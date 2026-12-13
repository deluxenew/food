/** Реклама: загрузка слотов и трекинг impression/click. */

import { useAdsStore } from '../stores/domain/ads';
import type { AdCampaign, AdSlotType } from '../types/domains/ads';

export function useAds() {
  const store = useAdsStore();

  /** Загрузить кампании слота витрины (banner / popup / promo_teaser). */
  function loadSlot(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
    return store.loadSlotCampaigns(tenantSlug, slot);
  }

  function trackImpression(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
    return store.recordImpression(tenantSlug, slot, campaignId);
  }

  function trackClick(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
    return store.recordClick(tenantSlug, slot, campaignId);
  }

  return {
    store,
    /** Админские списки (loadCampaigns) — витрина их не использует. */
    campaigns: computed(() => store.campaigns),
    activeCampaigns: computed(() => store.activeCampaigns),
    myHome3dCampaign: computed(() => store.myHome3dCampaign),
    loadSlot,
    trackImpression,
    trackClick,
  };
}
