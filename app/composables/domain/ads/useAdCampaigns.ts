/** Рекламные кампании: загрузка под разные поверхности + мутации платформы (F-SA7). */

import { useAdsStore } from '../../../stores/domain/ads';
import type { CampaignQuery } from '../../../services/mock/repositories/adRepository';
import type { AdCampaign, CampaignCreateRequest } from '../../../types/domains/ads';

export function useAdCampaigns(query: CampaignQuery = {}) {
  const store = useAdsStore();

  async function load(): Promise<AdCampaign[]> {
    await store.loadCampaigns(query);
    return store.campaigns;
  }

  async function loadStats(): Promise<void> {
    await store.loadCampaignStats();
  }

  async function createCampaign(request: CampaignCreateRequest): Promise<AdCampaign | null> {
    return store.createCampaign(request);
  }

  async function setCampaignActive(id: string, isActive: boolean): Promise<AdCampaign | null> {
    return store.setCampaignActive(id, isActive);
  }

  async function deleteCampaign(id: string): Promise<boolean> {
    return store.deleteCampaign(id);
  }

  function ctrOf(campaignId: string): number {
    return store.ctrOf(campaignId);
  }

  return {
    campaigns: computed(() => store.campaigns),
    activeCampaigns: computed(() => store.activeCampaigns),
    campaignStats: computed(() => store.campaignStats),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    ctrOf,
    load,
    loadStats,
    createCampaign,
    setCampaignActive,
    deleteCampaign,
  };
}