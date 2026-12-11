/** Рекламные кампании: загрузка под разные поверхности. */

import { useAdsStore } from '../../../stores/domain/ads';
import type { CampaignQuery } from '../../../services/mock/repositories/adRepository';
import type { AdCampaign } from '../../../types/domains/ads';

export function useAdCampaigns(query: CampaignQuery = {}) {
  const store = useAdsStore();

  async function load(): Promise<AdCampaign[]> {
    await store.loadCampaigns(query);
    return store.campaigns;
  }

  return {
    campaigns: computed(() => store.campaigns),
    activeCampaigns: computed(() => store.activeCampaigns),
    loading: computed(() => store.loading),
    load,
    recordImpression: (id: string) => store.recordImpression(id),
    recordClick: (id: string) => store.recordClick(id),
  };
}