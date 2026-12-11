/** Ads API: кампании и трекинг impressions/clicks. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { adRepository, type CampaignQuery } from '../../mock/repositories/adRepository';
import type { AdCampaign, AdSlotType } from '../../../types/domains/ads';

export const adsApi = {
  async list(query: CampaignQuery = {}): Promise<AdCampaign[]> {
    if (isMockMode()) return adRepository.list(query);
    return apiFetch<AdCampaign[]>('/ads/campaigns', {
      query: {
        scope: query.scope ?? undefined,
        tenantSlug: query.tenantSlug ?? undefined,
        slot: query.slot ?? undefined,
        status: query.status ?? undefined,
      },
    });
  },

  async getSlotCampaigns(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
    if (isMockMode()) return adRepository.getSlotCampaigns(tenantSlug, slot);
    return apiFetch<AdCampaign[]>(`/ads/slot/${encodeURIComponent(slot)}`, { tenantSlug });
  },

  async reportImpression(id: string): Promise<void> {
    if (isMockMode()) return adRepository.reportImpression(id);
    await apiFetch(`/ads/${encodeURIComponent(id)}/impression`, { method: 'POST' });
  },

  async reportClick(id: string): Promise<void> {
    if (isMockMode()) return adRepository.reportClick(id);
    await apiFetch(`/ads/${encodeURIComponent(id)}/click`, { method: 'POST' });
  },
};