import type { ID, ISODateTime } from '../common';

export type AdScope = 'tenant' | 'platform';

export type AdSlotType = 'banner' | 'popup' | 'promo_teaser';

export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'completed';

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

/** Специальный слот витрины для 3D-превью "My Home 3D". */
export const MY_HOME_3D_SLOT = 'my_home_3d' as const;