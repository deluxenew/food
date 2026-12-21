import type { ID, ISODateTime } from '../common';

export type AdScope = 'tenant' | 'platform';

export type AdSlotType = 'banner' | 'popup' | 'promo_teaser';

export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'completed';

/** Тип кампании backend (POST /platform/ads, паритет campaignCreateSchema). */
export type CampaignType = 'BANNER' | 'POPUP' | 'PUSH';

/** Плейсмент кампании backend (паритет campaignCreateSchema). */
export type CampaignPlacement = 'MENU_BOTTOM' | 'CART' | 'ORDER_STATUS' | 'PROMO_PAGE';

export type CreativeType = 'banner' | 'popup' | 'my_home_3d';

export interface AdCreative {
  id: ID;
  type: CreativeType;
  title: string;
  description: string | null;
  imageUrl: string | null;
  targetUrl: string | null;
  /** Произвольный payload под тип креатива (например, ссылка на 3D-сцену). */
  payload: Record<string, unknown> | null;
}

export interface AdCampaign {
  id: ID;
  scope: AdScope;
  /** Для tenant-кампаний; null — платформенная. */
  tenantSlug: ID | null;
  slot: AdSlotType;
  status: CampaignStatus;
  creative: AdCreative;
  impressions: number;
  clicks: number;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
}

/**
 * F-SA7: запрос создания кампании (паритет zod campaignCreateSchema backend):
 * name 1–200, type/placement enum; опциональные поля — как у backend.
 */
export interface CampaignCreateRequest {
  name: string;
  type: CampaignType;
  placement: CampaignPlacement;
  isActive?: boolean;
  priority?: number;
  startsAt?: ISODateTime;
  endsAt?: ISODateTime;
  targeting?: Record<string, unknown>;
  /** null/отсутствует — глобальная (платформенная) кампания. */
  tenantId?: string | null;
}

/**
 * F-SA7: агрегат платформенной статистики (паритет GET /platform/ads/stats, B-SA4):
 * ctr — процент clicks/impressions*100, округление до 2 знаков; 0 при impressions = 0.
 */
export interface CampaignStatsRow {
  campaignId: ID;
  impressions: number;
  clicks: number;
  ctr: number;
}

/** Специальный слот витрины для 3D-превью "My Home 3D". */
export const MY_HOME_3D_SLOT = 'my_home_3d' as const;