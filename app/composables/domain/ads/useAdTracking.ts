/** Трекинг рекламы: impression/click с защитой от дублей. */

import { useAdsStore } from '../../../stores/domain/ads';

export function useAdTracking() {
  const store = useAdsStore();

  /** Вызывать при появлении креатива на экране (AdTracker.vue). */
  function trackImpression(campaignId: string): Promise<void> {
    return store.recordImpression(campaignId);
  }

  /** Вызывать при клике по креативу. */
  function trackClick(campaignId: string): Promise<void> {
    return store.recordClick(campaignId);
  }

  return { trackImpression, trackClick };
}