/**
 * Ads API: кампании и трекинг impressions/clicks.
 * Real: публичный GET /ads?placement=&sessionId= (витрина) и списки кампаний
 * /tenant/ads | /platform/ads; трекинг — POST /ads/impressions|clicks.
 */

import { apiFetch } from '../http';
import { mapAdRow, mapSlotAd, toPlacement } from '../mappers';
import { safeUUID } from '../../../utils/uuid';
import type { BackendAdRow, BackendSlotAd } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { adRepository, type CampaignQuery } from '../../mock/repositories/adRepository';
import type { AdCampaign, AdSlotType } from '../../../types/domains/ads';

const SESSION_STORAGE_KEY = 'sp_ad_session';

/** Стабильный id сессии для частотного капa backend (client-only + SSR-фолбэк). */
function adSessionId(): string {
  if (import.meta.client) {
    try {
      const existing = localStorage.getItem(SESSION_STORAGE_KEY);
      if (existing) return existing;
      const generated = safeUUID();
      localStorage.setItem(SESSION_STORAGE_KEY, generated);
      return generated;
    } catch {
      return safeUUID();
    }
  }
  // N9-9: SSR-ветка — уникальная safeUUID() на вызов вместо общей константы
  // 'ssr-fallback' (общая константа склеивала sessionId всех SSR-гостей).
  return safeUUID();
}

export const adsApi = {
  async list(query: CampaignQuery = {}): Promise<AdCampaign[]> {
    if (isMockMode()) return adRepository.list(query);
    const scope = query.scope === 'platform' ? 'platform' : 'tenant';
    const path = scope === 'platform' ? '/platform/ads' : '/tenant/ads';
    // P1-10: tenant-скоуп обязан иметь явный tenantSlug — без заголовка
    // X-Tenant-Slug backend не понимает, чьи кампании запрашивать.
    if (scope === 'tenant' && !query.tenantSlug) {
      throw new Error('ADS_TENANT_SLUG_REQUIRED: для списка кампаний тенанта нужен tenantSlug');
    }
    const rows = await apiFetch<BackendAdRow[]>(path, {
      tenantSlug: scope === 'tenant' ? (query.tenantSlug ?? undefined) : undefined,
    });
    return rows.map((row) => mapAdRow(row, scope, scope === 'tenant' ? query.tenantSlug! : null));
  },

  async getSlotCampaigns(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
    if (isMockMode()) return adRepository.getSlotCampaigns(tenantSlug, slot);
    const ads = await apiFetch<BackendSlotAd[]>('/ads', {
      tenantSlug,
      query: { placement: toPlacement(slot), sessionId: adSessionId() },
    });
    return ads.map((ad) => mapSlotAd(ad, slot, tenantSlug));
  },

  async reportImpression(id: string): Promise<void> {
    if (isMockMode()) return adRepository.reportImpression(id);
    // id кампании = creativeId (см. mapSlotAd).
    await apiFetch('/ads/impressions', { method: 'POST', body: { creativeId: id, sessionId: adSessionId() } });
  },

  async reportClick(id: string): Promise<void> {
    if (isMockMode()) return adRepository.reportClick(id);
    await apiFetch('/ads/clicks', { method: 'POST', body: { creativeId: id, sessionId: adSessionId() } });
  },
};