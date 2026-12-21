/**
 * Ads API: кампании и трекинг impressions/clicks.
 * Real: публичный GET /ads?placement=&sessionId= (витрина) и списки кампаний
 * /tenant/ads | /platform/ads; трекинг — POST /ads/impressions|clicks.
 */

import { apiFetch } from '../http';
import { mapAdRow, mapCampaignStatsRow, mapSlotAd, toPlacement } from '../mappers';
import { safeUUID } from '../../../utils/uuid';
import type { BackendAdRow, BackendCampaignStatsRow, BackendSlotAd } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { adRepository, type CampaignQuery } from '../../mock/repositories/adRepository';
import type { AdCampaign, AdSlotType, CampaignCreateRequest, CampaignStatsRow } from '../../../types/domains/ads';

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

  /* ---------------- F-SA7: платформенные мутации кампаний (B-SA4) ---------------- */

  /** POST /platform/ads — создание кампании (SUPER_ADMIN); ответ — строка кампании. */
  async createCampaign(request: CampaignCreateRequest): Promise<AdCampaign> {
    if (isMockMode()) return adRepository.createCampaign(request);
    const row = await apiFetch<BackendAdRow>('/platform/ads', { method: 'POST', body: { ...request } });
    return mapAdRow(row, 'platform', null);
  },

  /**
   * PUT /platform/ads/:id — пауза/возобновление: тело `{isActive}`
   * (campaignUpdateSchema — partial; фронт меняет только активность).
   */
  async setCampaignActive(id: string, isActive: boolean): Promise<AdCampaign> {
    if (isMockMode()) return adRepository.setCampaignActive(id, isActive);
    const row = await apiFetch<BackendAdRow>(`/platform/ads/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: { isActive },
    });
    return mapAdRow(row, 'platform', null);
  },

  /** DELETE /platform/ads/:id — удаление кампании (404/422 — маппинг в сторе). */
  async deleteCampaign(id: string): Promise<void> {
    if (isMockMode()) {
      await adRepository.deleteCampaign(id);
      return;
    }
    await apiFetch(`/platform/ads/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  /** GET /platform/ads/stats — агрегат показов/кликов/CTR по всем кампаниям (B-SA4). */
  async listCampaignStats(): Promise<CampaignStatsRow[]> {
    if (isMockMode()) return adRepository.listCampaignStats();
    const rows = await apiFetch<BackendCampaignStatsRow[]>('/platform/ads/stats');
    return rows.map(mapCampaignStatsRow);
  },
};