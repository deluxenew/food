/**
 * Доменный store рекламы (P1-9): кампании слотов витрины хранятся per-slot
 * (`${tenantSlug}:${slot}`) и не затирают админские списки; трекинг
 * impression/click дедуплицируется по `slot:campaignId`.
 */

import { defineStore } from 'pinia';
import { adsApi } from '../../services/api/endpoints/ads';
import type { CampaignQuery } from '../../services/mock/repositories/adRepository';
import {
  MY_HOME_3D_SLOT,
  type AdCampaign,
  type AdSlotType,
  type CampaignCreateRequest,
  type CampaignStatsRow,
} from '../../types/domains/ads';

/** Ключ списка кампаний слота в state.slotCampaigns. */
export function slotCampaignKey(tenantSlug: string, slot: AdSlotType): string {
  return `${tenantSlug}:${slot}`;
}

interface AdsState {
  /** Списки админки/платформы (loadCampaigns) — витрина их не трогает. */
  campaigns: AdCampaign[];
  /** Кампании слотов витрины: `${tenantSlug}:${slot}` → список. */
  slotCampaigns: Record<string, AdCampaign[]>;
  /** F-SA7: агрегат показов/кликов/CTR платформы (loadCampaignStats, B-SA4). */
  campaignStats: CampaignStatsRow[];
  loading: boolean;
  error: string | null;
  /** Дедуп impression: `${slot}:${campaignId}` (один campaignId в разных слотах не мешает). */
  seenImpressions: Set<string>;
}

export const useAdsStore = defineStore('ads', {
  state: (): AdsState => ({
    campaigns: [],
    slotCampaigns: {},
    campaignStats: [],
    loading: false,
    error: null,
    seenImpressions: new Set(),
  }),

  getters: {
    /** Для админских списков: активные кампании. */
    activeCampaigns: (state): AdCampaign[] =>
      state.campaigns.filter((campaign) => campaign.status === 'active'),

    /** Кампания специального слота My Home 3D (или null) — по всем слотам витрины. */
    myHome3dCampaign(state): AdCampaign | null {
      for (const list of Object.values(state.slotCampaigns)) {
        const campaign = list.find(
          (entry) =>
            entry.status === 'active' &&
            (entry.slot === 'promo_teaser' || entry.creative.type === 'my_home_3d'),
        );
        if (campaign) return campaign;
      }
      return null;
    },

    /** CTR в процентах (админские списки); округление до 2 знаков — паритет backend (B-SA4). */
    ctrOf: (state) => (campaignId: string): number => {
      const campaign = state.campaigns.find((entry) => entry.id === campaignId);
      if (!campaign || campaign.impressions === 0) return 0;
      return Math.round((campaign.clicks / campaign.impressions) * 10000) / 100;
    },
  },

  actions: {
    /** Админские/платформенные списки (отдельно от слотов витрины). */
    async loadCampaigns(query: CampaignQuery = {}): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.campaigns = await adsApi.list(query);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ADS_LOAD_FAILED';
      } finally {
        this.loading = false;
      }
    },

    /* --------------------- F-SA7: мутации платформы (B-SA4) --------------------- */

    /** Агрегат статистики кампаний (GET /platform/ads/stats); ошибка → error, пустой список. */
    async loadCampaignStats(): Promise<void> {
      try {
        this.campaignStats = await adsApi.listCampaignStats();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'ADS_STATS_FAILED';
        this.campaignStats = [];
      }
    },

    /** Создание кампании (POST /platform/ads): дописывает в список; ошибка → error, null. */
    async createCampaign(request: CampaignCreateRequest): Promise<AdCampaign | null> {
      try {
        const created = await adsApi.createCampaign(request);
        this.campaigns.push(created);
        return created;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'CAMPAIGN_CREATE_FAILED';
        return null;
      }
    },

    /** Пауза/возобновление (PUT /platform/ads/:id {isActive}); ошибка → error, null. */
    async setCampaignActive(id: string, isActive: boolean): Promise<AdCampaign | null> {
      try {
        const updated = await adsApi.setCampaignActive(id, isActive);
        const index = this.campaigns.findIndex((item) => item.id === id);
        if (index >= 0) this.campaigns[index] = updated;
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'CAMPAIGN_UPDATE_FAILED';
        return null;
      }
    },

    /** Удаление кампании (DELETE /platform/ads/:id); строка статистики снимается; ошибка → false. */
    async deleteCampaign(id: string): Promise<boolean> {
      try {
        await adsApi.deleteCampaign(id);
        this.campaigns = this.campaigns.filter((item) => item.id !== id);
        this.campaignStats = this.campaignStats.filter((row) => row.campaignId !== id);
        return true;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'CAMPAIGN_DELETE_FAILED';
        return false;
      }
    },

    /** Записать список кампаний конкретного слота витрины. */
    setSlotCampaigns(tenantSlug: string, slot: AdSlotType, campaigns: AdCampaign[]): void {
      this.slotCampaigns[slotCampaignKey(tenantSlug, slot)] = campaigns;
    },

    /** Загрузить кампании слота витрины; ошибка → пустой список, UI не ломаем. */
    async loadSlotCampaigns(tenantSlug: string, slot: AdSlotType): Promise<AdCampaign[]> {
      try {
        const campaigns = await adsApi.getSlotCampaigns(tenantSlug, slot);
        this.setSlotCampaigns(tenantSlug, slot, campaigns);
        return campaigns;
      } catch {
        this.setSlotCampaigns(tenantSlug, slot, []);
        return [];
      }
    },

    /** Ищем кампанию сначала в своём слоте, затем по всем слотам витрины. */
    findSlotCampaign(tenantSlug: string, slot: AdSlotType, campaignId: string): AdCampaign | undefined {
      const own = this.slotCampaigns[slotCampaignKey(tenantSlug, slot)];
      if (own) {
        const found = own.find((entry) => entry.id === campaignId);
        if (found) return found;
      }
      for (const list of Object.values(this.slotCampaigns)) {
        const found = list.find((entry) => entry.id === campaignId);
        if (found) return found;
      }
      return undefined;
    },

    /** Фиксирует impression один раз на `slot:campaignId` в рамках сессии store. */
    async recordImpression(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
      const dedupeKey = `${slot}:${campaignId}`;
      if (this.seenImpressions.has(dedupeKey)) return;
      this.seenImpressions.add(dedupeKey);
      const campaign = this.findSlotCampaign(tenantSlug, slot, campaignId);
      if (campaign) campaign.impressions += 1;
      try {
        await adsApi.reportImpression(campaignId);
      } catch {
        // Трекинг не должен ломать UI.
      }
    },

    async recordClick(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
      const campaign = this.findSlotCampaign(tenantSlug, slot, campaignId);
      if (campaign) campaign.clicks += 1;
      try {
        await adsApi.reportClick(campaignId);
      } catch {
        // Трекинг не должен ломать UI.
      }
    },

    /** Сброс tenant-scoped состояния витрины (при смене тенанта, P2-2). */
    reset(): void {
      this.slotCampaigns = {};
      this.seenImpressions = new Set();
    },
  },
});

/** Convenience: слот My Home 3D. */
export const myHome3dSlot = MY_HOME_3D_SLOT;
