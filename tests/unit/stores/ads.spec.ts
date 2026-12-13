import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAdsStore, slotCampaignKey } from '../../../app/stores/domain/ads';
import type { AdCampaign, AdSlotType } from '../../../app/types/domains/ads';

const getSlotCampaigns = vi.fn();
const reportImpression = vi.fn();
const reportClick = vi.fn();

vi.mock('../../../app/services/api/endpoints/ads', () => ({
  adsApi: {
    list: vi.fn(async () => []),
    getSlotCampaigns: (...args: unknown[]) => getSlotCampaigns(...args),
    reportImpression: (...args: unknown[]) => reportImpression(...args),
    reportClick: (...args: unknown[]) => reportClick(...args),
  },
}));

const SLUG = 'demo-shaurma';

function fakeCampaign(overrides: Partial<AdCampaign> = {}): AdCampaign {
  return {
    id: 'camp-1',
    scope: 'tenant',
    tenantSlug: SLUG,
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
    impressions: 10,
    clicks: 1,
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: '2026-12-31T00:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
  getSlotCampaigns.mockReset();
  reportImpression.mockReset();
  reportClick.mockReset();
  reportImpression.mockResolvedValue(undefined);
  reportClick.mockResolvedValue(undefined);
});

describe('ads store (P1-9)', () => {
  it('loadSlotCampaigns пишет список под ключом slug:slot и не трогает campaigns', async () => {
    const store = useAdsStore();
    getSlotCampaigns.mockResolvedValueOnce([fakeCampaign({ slot: 'banner' })]);

    const result = await store.loadSlotCampaigns(SLUG, 'banner');

    expect(result).toHaveLength(1);
    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'banner')]).toHaveLength(1);
    // Админский список не затёрт слотом витрины.
    expect(store.campaigns).toEqual([]);
  });

  it('два слота хранятся независимо — второй не затирает первый', async () => {
    const store = useAdsStore();
    getSlotCampaigns.mockResolvedValueOnce([fakeCampaign({ slot: 'banner' })]);
    getSlotCampaigns.mockResolvedValueOnce([fakeCampaign({ id: 'camp-2', slot: 'popup' })]);

    await store.loadSlotCampaigns(SLUG, 'banner');
    await store.loadSlotCampaigns(SLUG, 'popup');

    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'banner')][0]!.id).toBe('camp-1');
    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'popup')][0]!.id).toBe('camp-2');
  });

  it('recordImpression дедуплицирует по slot:campaignId — один слот, один вызов API', async () => {
    const store = useAdsStore();
    const campaign = fakeCampaign();
    store.setSlotCampaigns(SLUG, 'banner', [campaign]);

    await store.recordImpression(SLUG, 'banner', 'camp-1');
    await store.recordImpression(SLUG, 'banner', 'camp-1');

    expect(reportImpression).toHaveBeenCalledTimes(1);
    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'banner')][0]!.impressions).toBe(11);
  });

  it('один campaignId в разных слотах — impression фиксируется для каждого слота', async () => {
    const store = useAdsStore();
    const campaign = fakeCampaign();
    store.setSlotCampaigns(SLUG, 'banner', [campaign]);
    store.setSlotCampaigns(SLUG, 'popup', [campaign]);

    await store.recordImpression(SLUG, 'banner', 'camp-1');
    await store.recordImpression(SLUG, 'popup', 'camp-1');

    expect(reportImpression).toHaveBeenCalledTimes(2);
  });

  it('recordClick инкрементит кампанию и репортит в API', async () => {
    const store = useAdsStore();
    store.setSlotCampaigns(SLUG, 'banner', [fakeCampaign()]);

    await store.recordClick(SLUG, 'banner', 'camp-1');

    expect(reportClick).toHaveBeenCalledTimes(1);
    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'banner')][0]!.clicks).toBe(2);
  });

  it('myHome3dCampaign находит активную кампанию promo_teaser среди слотов', async () => {
    const store = useAdsStore();
    store.setSlotCampaigns(SLUG, 'banner', [fakeCampaign()]);
    store.setSlotCampaigns(SLUG, 'promo_teaser', [fakeCampaign({ id: 'camp-3', slot: 'promo_teaser' })]);

    expect(store.myHome3dCampaign?.id).toBe('camp-3');
  });

  it('ошибка загрузки слота даёт пустой список (UI не ломается)', async () => {
    const store = useAdsStore();
    getSlotCampaigns.mockRejectedValueOnce(new Error('network'));

    const result = await store.loadSlotCampaigns(SLUG, 'banner' as AdSlotType);

    expect(result).toEqual([]);
    expect(store.slotCampaigns[slotCampaignKey(SLUG, 'banner')]).toEqual([]);
  });
});
