/** Трекинг рекламы: impression/click с дедупом по слоту+кампании. */

import { useAdsStore } from '../../../stores/domain/ads';
import type { AdSlotType } from '../../../types/domains/ads';

export function useAdTracking() {
  const store = useAdsStore();

  /** Вызывать при достаточно долгой видимости креатива (AdTracker.vue). */
  function trackImpression(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
    return store.recordImpression(tenantSlug, slot, campaignId);
  }

  /** Вызывать при клике по креативу. */
  function trackClick(tenantSlug: string, slot: AdSlotType, campaignId: string): Promise<void> {
    return store.recordClick(tenantSlug, slot, campaignId);
  }

  return { trackImpression, trackClick };
}
