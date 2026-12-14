/** Курьеры: список и статусы. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useDeliveryStore } from '../../../stores/domain/delivery';
import type { Courier, CourierStatus } from '../../../types/domains/delivery';

export const COURIER_STATUS_META: Record<CourierStatus, { label: string; tone: 'neutral' | 'success' | 'warning' }> = {
  free: { label: 'Свободен', tone: 'success' },
  busy: { label: 'Занят', tone: 'warning' },
  offline: { label: 'Не на смене', tone: 'neutral' },
};

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useCouriers(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useDeliveryStore();

  async function load(): Promise<Courier[]> {
    await store.load(toValue(tenantSlug));
    return store.couriers;
  }

  return {
    couriers: computed(() => store.couriers),
    meta: COURIER_STATUS_META,
    load,
  };
}
