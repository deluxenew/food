/** Доменный store рекламы: кампании, impression/click трекинг, слот My Home 3D. */

import { defineStore } from 'pinia';
import { adsApi } from '../../services/api/endpoints/ads';
import type { CampaignQuery } from '../../services/mock/repositories/adRepository';
import { MY_HOME_3D_SLOT, type AdCampaign, type AdSlotType } from '../../types/domains/ads';

interface AdsState {
  campaigns: AdCampaign[];
  loading: boolean;
  error: string | null;
  /** campaignId, по которым уже зафиксирован impression (защита от дублей). */
  seenImpressions: Set<string>;
}

export const useAdsStore = defineStore('ads', {
  state: (): AdsState => ({
    campaigns: [],
    loading: false,
    error: null,
    seenImpressions: new Set(),
  }),

  getters: {
    activeCampaigns: (state): AdCampaign[] =>
      state.campaigns.filter((campaign) => campaign.status === 'active'),

    /** Кампания специального слота My Home 3D (или null). */
    myHome3dCampaign: (state): AdCampaign | null =>
      state.campaigns.find(
        (campaign) =>
          campaign.status === 'active' &&
          (campaign.slot === 'promo_teaser' || campaign.creative.type === 'my_home_3d'),
      ) ?? null,

    /** CTR в процентах. */
    ctrOf: (state) => (campaignId: string): number => {
      const campaign = state.campaigns.find((entry) => entry.id === campaignId);
      if (!campaign || campaign.impressions === 0) return 0;
      return Math.round((campaign.clicks / campaign.impressions) * 1000) / 10;
    },
  },

  actions: {
    async loadCampaigns(query: CampaignQuery = {}): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.campaigns = await adsApi.list(query);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ADS_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async loadSlotCampaigns(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
      try {
        return await adsApi.getSlotCampaigns(tenantSlug, slot);
      } catch {
        return [];
      }
    },

    /** Фиксирует impression один раз на campaignId в рамках сессии store. */
    async recordImpression(campaignId: string): Promise<void> {
      if (this.seenImpressions.has(campaignId)) return;
      this.seenImpressions.add(campaignId);
      const campaign = this.campaigns.find((entry) => entry.id === campaignId);
      if (campaign) campaign.impressions += 1;
      try {
        await adsApi.reportImpression(campaignId);
      } catch {
        // Трекинг не должен ломать UI.
      }
    },

    async recordClick(campaignId: string): Promise<void> {
      const campaign = this.campaigns.find((entry) => entry.id === campaignId);
      if (campaign) campaign.clicks += 1;
      try {
        await adsApi.reportClick(campaignId);
      } catch {
        // Трекинг не должен ломать UI.
      }
    },

    /** Загрузка кампаний конкретного слота витрины. */
    async loadForSlot(tenantSlug: string, slot: AdSlotType): Promise<void> {
      this.campaigns = await this.loadSlotCampaigns(tenantSlug, slot);
    },
  },
});

/** Convenience: слот My Home 3D. */
export const myHome3dSlot = MY_HOME_3D_SLOT;