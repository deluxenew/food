import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAdsStore, slotCampaignKey } from '../../../app/stores/domain/ads';
import type { AdCampaign, AdSlotType } from '../../../app/types/domains/ads';

const getSlotCampaigns = vi.fn();
const reportImpression = vi.fn();
const reportClick = vi.fn();
const listCampaignStats = vi.fn();
const createCampaign = vi.fn();
const setCampaignActive = vi.fn();
const deleteCampaign = vi.fn();

vi.mock('../../../app/services/api/endpoints/ads', () => ({
  adsApi: {
    list: vi.fn(async () => []),
    getSlotCampaigns: (...args: unknown[]) => getSlotCampaigns(...args),
    reportImpression: (...args: unknown[]) => reportImpression(...args),
    reportClick: (...args: unknown[]) => reportClick(...args),
    listCampaignStats: (...args: unknown[]) => listCampaignStats(...args),
    createCampaign: (...args: unknown[]) => createCampaign(...args),
    setCampaignActive: (...args: unknown[]) => setCampaignActive(...args),
    deleteCampaign: (...args: unknown[]) => deleteCampaign(...args),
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
  listCampaignStats.mockReset();
  createCampaign.mockReset();
  setCampaignActive.mockReset();
  deleteCampaign.mockReset();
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

describe('ads store — платформенные мутации (F-SA7)', () => {
  it('createCampaign дописывает кампанию в список', async () => {
    const store = useAdsStore();
    createCampaign.mockResolvedValueOnce(fakeCampaign({ id: 'camp-9' }));

    const created = await store.createCampaign({ name: 'Новая', type: 'BANNER', placement: 'CART' });

    expect(created?.id).toBe('camp-9');
    expect(store.campaigns.map((campaign) => campaign.id)).toEqual(['camp-9']);
    expect(store.error).toBeNull();
  });

  it('ошибка создания → error и null, список не меняется', async () => {
    const store = useAdsStore();
    createCampaign.mockRejectedValueOnce(new Error('boom'));

    const created = await store.createCampaign({ name: 'Новая', type: 'BANNER', placement: 'CART' });

    expect(created).toBeNull();
    expect(store.error).toBe('boom');
    expect(store.campaigns).toEqual([]);
  });

  it('setCampaignActive патчит строку списка по id', async () => {
    const store = useAdsStore();
    store.campaigns = [fakeCampaign()];
    setCampaignActive.mockResolvedValueOnce(fakeCampaign({ status: 'paused' }));

    const updated = await store.setCampaignActive('camp-1', false);

    expect(updated?.status).toBe('paused');
    expect(store.campaigns[0]!.status).toBe('paused');
  });

  it('deleteCampaign снимает кампанию и её строку статистики', async () => {
    const store = useAdsStore();
    store.campaigns = [fakeCampaign(), fakeCampaign({ id: 'camp-2' })];
    store.campaignStats = [
      { campaignId: 'camp-1', impressions: 10, clicks: 1, ctr: 10 },
      { campaignId: 'camp-2', impressions: 5, clicks: 0, ctr: 0 },
    ];
    deleteCampaign.mockResolvedValueOnce(undefined);

    const deleted = await store.deleteCampaign('camp-1');

    expect(deleted).toBe(true);
    expect(store.campaigns.map((campaign) => campaign.id)).toEqual(['camp-2']);
    expect(store.campaignStats.map((row) => row.campaignId)).toEqual(['camp-2']);
  });

  it('ошибка удаления → false, список не меняется', async () => {
    const store = useAdsStore();
    store.campaigns = [fakeCampaign()];
    deleteCampaign.mockRejectedValueOnce(new Error('boom'));

    expect(await store.deleteCampaign('camp-1')).toBe(false);
    expect(store.campaigns).toHaveLength(1);
  });

  it('loadCampaignStats: ошибка → пустой список и error', async () => {
    const store = useAdsStore();
    listCampaignStats.mockRejectedValueOnce(new Error('boom'));

    await store.loadCampaignStats();

    expect(store.campaignStats).toEqual([]);
    expect(store.error).toBe('boom');
  });

  it('ctrOf округляет CTR до 2 знаков (паритет backend)', () => {
    const store = useAdsStore();
    store.campaigns = [fakeCampaign({ impressions: 1240, clicks: 87 })];

    expect(store.ctrOf('camp-1')).toBe(7.02);
  });
});
