/**
 * R1.1d (Prompts 19): публикация живой геопозиции курьера.
 * Real: socket /staff `courier:location` {deliveryId, lat, lon}, троттл 5 с
 * (backend хранит последнюю точку в Redis 120 с и шлёт клиенту delivery:location).
 * Mock: REST-паритет через courierRepository (e2e без сети).
 */
import { onScopeDispose, ref } from 'vue';
import { courierApi } from '../../../services/api/endpoints/courier';
import { isMockMode } from '../../../services/mock/mockMode';
import { useRealtimeStore } from '../../../stores/realtime';
import type { CourierLocation } from '../../../types/domains/delivery';

export const COURIER_LOCATION_THROTTLE_MS = 5_000;

export function useCourierLocation(ctx: { tenantSlug?: string } = {}) {
  const realtime = useRealtimeStore();
  const active = ref(false);
  const last = ref<CourierLocation | null>(null);
  const error = ref<string | null>(null);
  let watchId: number | null = null;
  let lastSentAt = 0;
  let deliveryId = '';

  function stop(): void {
    if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
    active.value = false;
  }

  async function publish(lat: number, lon: number): Promise<void> {
    const now = Date.now();
    if (now - lastSentAt < COURIER_LOCATION_THROTTLE_MS) return;
    lastSentAt = now;
    const point: CourierLocation = {
      orderId: '',
      lat,
      lon,
      recordedAt: new Date().toISOString(),
    };
    try {
      if (isMockMode()) {
        const saved = await courierApi.publishLocation(deliveryId, { lat, lon }, ctx.tenantSlug);
        last.value = saved;
      } else {
        realtime.connectStaff(ctx.tenantSlug ?? '');
        realtime.emitStaff('courier:location', { deliveryId, lat, lon });
        last.value = point;
      }
      error.value = null;
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось отправить геопозицию';
    }
  }

  function start(id: string): void {
    if (!import.meta.client || typeof navigator === 'undefined' || !navigator.geolocation) {
      error.value = 'Геолокация недоступна в этом браузере';
      return;
    }
    deliveryId = id;
    lastSentAt = 0; // первая публикация — сразу
    active.value = true;
    error.value = null;
    watchId = navigator.geolocation.watchPosition(
      (position) => void publish(position.coords.latitude, position.coords.longitude),
      (cause) => {
        error.value = cause.message || 'Не удалось получить геопозицию';
        stop();
      },
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 10_000 },
    );
  }

  onScopeDispose(stop);

  return { active, last, error, start, stop };
}
