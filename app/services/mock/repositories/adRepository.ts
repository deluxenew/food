/** Mock-репозиторий рекламы: кампании, CRUD платформы (F-SA7), impression/click трекинг. */

import type {
  AdCampaign,
  AdScope,
  AdSlotType,
  CampaignCreateRequest,
  CampaignPlacement,
  CampaignStatsRow,
  CampaignType,
} from '../../../types/domains/ads';
import { campaigns } from '../data/ads';
import { pushAuditLog } from '../data/audit';
import { MockApiError, MockNotFoundError, simulateLatency } from '../mockMode';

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

/* ------------------- F-SA7: платформенные мутации (B-SA4) ------------------- */

/** Паритет enum'ов campaignCreateSchema backend (dto/ads.dto.ts). */
const CAMPAIGN_TYPES: readonly CampaignType[] = ['BANNER', 'POPUP', 'PUSH'];
const CAMPAIGN_PLACEMENTS: readonly CampaignPlacement[] = ['MENU_BOTTOM', 'CART', 'ORDER_STATUS', 'PROMO_PAGE'];

/** Плейсмент → слот витрины (паритет PLACEMENT_SLOT_MAP мапперов). */
const PLACEMENT_SLOT: Record<CampaignPlacement, AdSlotType> = {
  MENU_BOTTOM: 'banner',
  CART: 'popup',
  ORDER_STATUS: 'popup',
  PROMO_PAGE: 'promo_teaser',
};

/** Счётчик id новых кампаний/креативов (сид — camp-1…camp-5/cr-ad-1…cr-ad-5). */
let nextMockId = 6;

/** CTR-процент с округлением до 2 знаков (паритет buildCampaignStats backend). */
function ctrPercent(impressions: number, clicks: number): number {
  if (impressions === 0) return 0;
  return Math.round((clicks / impressions) * 10000) / 100;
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

  /* ---------------- F-SA7: создание/пауза/удаление + статистика ---------------- */

  /**
   * Mock-паритет POST /platform/ads: клиент-валидация по campaignCreateSchema
   * (name 1–200, type/placement enum → 422); новая кампания — платформенная,
   * со синтезированным креативом (паритет mapAdRow: PUSH → banner).
   * Backend аудит не ведёт (create/update не логируются) — записи нет.
   */
  async createCampaign(request: CampaignCreateRequest): Promise<AdCampaign> {
    await simulateLatency();
    const name = request.name.trim();
    if (!name || name.length > 200) {
      throw new MockApiError(422, 'Название кампании: от 1 до 200 символов');
    }
    if (!CAMPAIGN_TYPES.includes(request.type)) {
      throw new MockApiError(422, 'Тип кампании: BANNER, POPUP или PUSH');
    }
    if (!CAMPAIGN_PLACEMENTS.includes(request.placement)) {
      throw new MockApiError(422, 'Плейсмент: MENU_BOTTOM, CART, ORDER_STATUS или PROMO_PAGE');
    }
    const campaign: AdCampaign = {
      id: `camp-${nextMockId++}`,
      scope: 'platform',
      tenantSlug: null,
      slot: PLACEMENT_SLOT[request.placement],
      status: request.isActive === false ? 'paused' : 'active',
      creative: {
        id: `cr-${nextMockId++}`,
        type: request.type === 'POPUP' ? 'popup' : 'banner',
        title: name,
        description: null,
        imageUrl: null,
        targetUrl: null,
        payload: null,
      },
      impressions: 0,
      clicks: 0,
      startsAt: request.startsAt ?? new Date().toISOString(),
      endsAt: request.endsAt ?? new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };
    campaigns.push(campaign);
    return campaign;
  },

  /**
   * Mock-паритет PUT /platform/ads/:id с `{isActive}` (campaignUpdateSchema
   * partial): статус active ↔ paused; 404 при отсутствии кампании.
   */
  async setCampaignActive(id: string, isActive: boolean): Promise<AdCampaign> {
    await simulateLatency();
    const campaign = findCampaign(id);
    campaign.status = isActive ? 'active' : 'paused';
    return campaign;
  },

  /**
   * Mock-паритет DELETE /platform/ads/:id: жёсткое удаление (креатив — внутри
   * записи кампании) + аудит campaign.deleted (before {id, name}, паритет
   * backend-семантики; tenantSlug кампании — как tenantId backend-аудита).
   */
  async deleteCampaign(id: string): Promise<{ id: string; deleted: true }> {
    await simulateLatency();
    const campaign = findCampaign(id);
    campaigns.splice(campaigns.indexOf(campaign), 1);
    pushAuditLog({
      action: 'campaign.deleted',
      targetId: campaign.id,
      tenantSlug: campaign.tenantSlug,
      targetType: 'campaign',
      meta: { before: { id: campaign.id, name: campaign.creative.title } },
    });
    return { id, deleted: true };
  },

  /**
   * Mock-паритет GET /platform/ads/stats (B-SA4): агрегат по ВСЕМ кампаниям
   * (включая нулевые — показы/клики хранятся на записи кампании); ctr — 2 знака.
   */
  async listCampaignStats(): Promise<CampaignStatsRow[]> {
    await simulateLatency(60);
    return campaigns.map((campaign) => ({
      campaignId: campaign.id,
      impressions: campaign.impressions,
      clicks: campaign.clicks,
      ctr: ctrPercent(campaign.impressions, campaign.clicks),
    }));
  },
};