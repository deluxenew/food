/** Общий mock-стор живых позиций курьера (R1.1d): orderId → точка. */
import type { CourierLocation } from '../../../types/domains/delivery';

const KEY = 'mock-courier-locations';

function read(): Record<string, CourierLocation> {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, CourierLocation>) : {};
  } catch {
    return {};
  }
}

function write(all: Record<string, CourierLocation>): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(KEY, JSON.stringify(all));
}

export const courierLocationStore = {
  get(orderId: string): CourierLocation | null {
    return read()[orderId] ?? null;
  },

  put(location: CourierLocation): CourierLocation {
    write({ ...read(), [location.orderId]: location });
    return { ...location };
  },

  clear(): void {
    write({});
  },
};
