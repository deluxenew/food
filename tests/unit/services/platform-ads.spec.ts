import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adsApi } from '../../../app/services/api/endpoints/ads';

/**
 * F-SA7: платформенные мутации кампаний (real-режим, B-SA4-контракт):
 * POST /platform/ads, PUT /platform/ads/:id {isActive}, DELETE /platform/ads/:id,
 * GET /platform/ads/stats (маппинг строк агрегата).
 */

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
  MockApiError: class MockApiError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapAdRow: (row: { id: string }) => ({ id: `mapped-${row.id}` }),
  mapCampaignStatsRow: (row: { campaignId: string }) => ({ campaignId: `mapped-${row.campaignId}` }),
  mapSlotAd: vi.fn(),
  toPlacement: vi.fn(),
}));

vi.mock('../../../app/services/mock/repositories/adRepository', () => ({
  adRepository: {
    list: vi.fn(),
    getSlotCampaigns: vi.fn(),
    reportImpression: vi.fn(),
    reportClick: vi.fn(),
    createCampaign: vi.fn(),
    setCampaignActive: vi.fn(),
    deleteCampaign: vi.fn(),
    listCampaignStats: vi.fn(),
  },
}));

describe('adsApi — платформенные кампании (F-SA7, real)', () => {
  beforeEach(() => {
    apiFetch.mockReset();
  });

  it('createCampaign: POST /platform/ads, тело запроса как есть, маппинг строки', async () => {
    apiFetch.mockResolvedValue({ id: 'camp-new' });

    const result = await adsApi.createCampaign({ name: 'Тест', type: 'BANNER', placement: 'MENU_BOTTOM' });

    expect(apiFetch).toHaveBeenCalledWith('/platform/ads', {
      method: 'POST',
      body: { name: 'Тест', type: 'BANNER', placement: 'MENU_BOTTOM' },
    });
    expect(result).toEqual({ id: 'mapped-camp-new' });
  });

  it('setCampaignActive: PUT /platform/ads/:id, тело {isActive}', async () => {
    apiFetch.mockResolvedValue({ id: 'camp-1' });

    await adsApi.setCampaignActive('camp-1', false);

    expect(apiFetch).toHaveBeenCalledWith('/platform/ads/camp-1', { method: 'PUT', body: { isActive: false } });
  });

  it('deleteCampaign: DELETE /platform/ads/:id', async () => {
    apiFetch.mockResolvedValue({ id: 'camp-1', deleted: true });

    await adsApi.deleteCampaign('camp-1');

    expect(apiFetch).toHaveBeenCalledWith('/platform/ads/camp-1', { method: 'DELETE' });
  });

  it('listCampaignStats: GET /platform/ads/stats, маппинг строк агрегата', async () => {
    apiFetch.mockResolvedValue([
      { campaignId: 'camp-1', impressions: 100, clicks: 5, ctr: 5 },
      { campaignId: 'camp-2', impressions: 0, clicks: 0, ctr: 0 },
    ]);

    const rows = await adsApi.listCampaignStats();

    expect(apiFetch).toHaveBeenCalledWith('/platform/ads/stats');
    expect(rows).toEqual([{ campaignId: 'mapped-camp-1' }, { campaignId: 'mapped-camp-2' }]);
  });
});