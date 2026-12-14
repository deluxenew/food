/** Кухонные станции: метаданные и фильтр. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useQueueStore } from '../../../stores/domain/queue';
import type { KitchenStation } from '../../../types/domains/queue';

export const STATION_META: Record<KitchenStation, { label: string }> = {
  grill: { label: 'Гриль' },
  cold: { label: 'Холодный цех' },
  cashier: { label: 'Касса' },
  delivery: { label: 'Доставка' },
};

export const STATIONS: readonly KitchenStation[] = ['grill', 'cold', 'cashier', 'delivery'];

/** @param tenantSlug — ref/getter (N4): резолвится реактивно. */
export function useKitchenStation(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useQueueStore();

  function select(station: KitchenStation | null): void {
    store.setStation(station);
  }

  return {
    stations: STATIONS,
    meta: STATION_META,
    active: computed(() => store.station),
    select,
    tenantSlug: computed(() => toValue(tenantSlug)),
  };
}
