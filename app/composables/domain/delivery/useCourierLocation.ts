/**
 * R1.1d: отправка живой геопозиции курьера (backend R1.1c).
 * watchPosition запускается только по действию пользователя (permission),
 * публикации ограничены интервалом — не шлём каждую навигационную запись.
 */
import { onScopeDispose, ref } from 'vue';
import { courierApi } from '../../../services/api/endpoints/courier';
import type { CourierLocation } from '../../../types/domains/delivery';

export const LOCATION_MIN_INTERVAL_MS = 10_000;

export function useCourierLocation(ctx: { tenantSlug?: string } = {}) {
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
    if (now - lastSentAt < LOCATION_MIN_INTERVAL_MS) return;
    lastSentAt = now;
    try {
      last.value = await courierApi.publishLocation(deliveryId, { lat, lon }, ctx.tenantSlug);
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
