/** Mock-репозиторий рекламы: кампании, impression/click трекинг. */

import type { AdCampaign, AdScope, AdSlotType } from '../../../types/domains/ads';
import { campaigns } from '../data/ads';
import { MockNotFoundError, simulateLatency } from '../mockMode';

export interface CampaignQuery {
  scope?: AdScope;
  tenantSlug?: string | null;
  slot?: AdSlotType;
  status?: AdCampaign['status'];
}

function findCampaign(id: string): AdCampaign {
  const campaign = campaigns.find((item) => item.id === id);
  if (!campaign) {
    throw new MockNotFoundError(`campaign:${id}`);
  }
  return campaign;
}

export const adRepository = {
  async list(query: CampaignQuery = {}): Promise<AdCampaign[]> {
    await simulateLatency(60);
    return campaigns.filter((campaign) => {
      if (query.scope && campaign.scope !== query.scope) return false;
      if (query.tenantSlug !== undefined && campaign.tenantSlug !== query.tenantSlug) return false;
      if (query.slot && campaign.slot !== query.slot) return false;
      if (query.status && campaign.status !== query.status) return false;
      return true;
    });
  },

  /** Только активные кампании для конкретного слота витрины. */
  async getSlotCampaigns(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
    await simulateLatency(40);
    return campaigns.filter(
      (campaign) =>
        campaign.slot === slot &&
        campaign.status === 'active' &&
        (campaign.scope === 'platform' || campaign.tenantSlug === tenantSlug),
    );
  },

  async reportImpression(id: string): Promise<void> {
    await simulateLatency(20);
    findCampaign(id).impressions += 1;
  },

  async reportClick(id: string): Promise<void> {
    await simulateLatency(20);
    findCampaign(id).clicks += 1;
  },
};