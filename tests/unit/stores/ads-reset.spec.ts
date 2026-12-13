import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAdsStore, slotCampaignKey } from '../../../app/stores/domain/ads';
import type { AdCampaign } from '../../../app/types/domains/ads';

vi.mock('../../../app/services/api/endpoints/ads', () => ({
  adsApi: {
    list: vi.fn(async () => []),
    getSlotCampaigns: vi.fn(async () => []),
    reportImpression: vi.fn(async () => {}),
    reportClick: vi.fn(async () => {}),
  },
}));

function fakeCampaign(): AdCampaign {
  return {
    id: 'camp-1',
    scope: 'tenant',
    tenantSlug: 'demo-shaurma',
    slot: 'banner',
    status: 'active',
    creative: {
      id: 'cr-1',
      type: 'banner',
      title: 'Креатив',
      description: null,
      imageUrl: null,
      targetUrl: null,
      payload: null,
    },
    impressions: 0,
    clicks: 0,
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: '2026-12-31T00:00:00.000Z',
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('ads store reset (P2-2)', () => {
  it('reset очищает слоты и дедуп impression', async () => {
    const store = useAdsStore();
    store.setSlotCampaigns('demo-shaurma', 'banner', [fakeCampaign()]);
    await store.recordImpression('demo-shaurma', 'banner', 'camp-1');

    store.reset();

    expect(store.slotCampaigns).toEqual({});
    expect(store.seenImpressions.size).toBe(0);
  });

  it('после reset тот же campaignId снова трекается (дедуп сброшен)', async () => {
    const store = useAdsStore();
    await store.recordImpression('demo-shaurma', 'banner', 'camp-1');
    expect(store.seenImpressions.has('banner:camp-1')).toBe(true);

    store.reset();
    store.setSlotCampaigns('demo-shaurma', 'banner', [fakeCampaign()]);
    await store.recordImpression('demo-shaurma', 'banner', 'camp-1');

    expect(store.seenImpressions.has('banner:camp-1')).toBe(true);
    expect(store.slotCampaigns[slotCampaignKey('demo-shaurma', 'banner')]![0]!.impressions).toBe(1);
  });
});
