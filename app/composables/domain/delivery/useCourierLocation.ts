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

/** F8: watchdog — сколько ждём первый колбэк позиции до явной ошибки. */
export const COURIER_GEO_WATCHDOG_MS = 15_000;

/** Канал публикации: mock → репозиторий; real → socket /staff, при отсутствии соединения → REST. */
export type CourierLocationChannel = 'mock' | 'socket' | 'rest';

/** Состояние разрешения геолокации из permissions.query (или unsupported). */
export type GeolocationPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

/**
 * F8: нормализация ответа navigator.permissions.query({name:'geolocation'}):
 * 'denied' → не стартуем watch; 'prompt' → стартуем с watchdog; иначе как раньше.
 */
export function geolocationPermissionState(result: unknown): GeolocationPermissionState {
  const state = typeof result === 'object' && result !== null ? (result as { state?: unknown }).state : undefined;
  if (state === 'granted' || state === 'denied' || state === 'prompt') return state;
  return 'unsupported';
}

/**
 * F3: понятный текст ошибки геолокации (GeolocationPositionError.code).
 * Chrome не вызывает error-колбэк, пока ждёт ответа на permission-prompt,
 * но после отказа/таймаута показываем причину, а не «Ожидание координат…».
 */
export function courierGeoErrorText(cause: unknown): string {
  const code = typeof cause === 'object' && cause !== null ? (cause as { code?: unknown }).code : undefined;
  if (code === 1) return 'Геолокация запрещена — разрешите доступ к местоположению в браузере';
  if (code === 2) return 'Позиция сейчас недоступна — проверьте соединение и попробуйте снова';
  if (code === 3) return 'Не удалось получить позицию вовремя — попробуйте ещё раз';
  return cause instanceof Error && cause.message ? cause.message : 'Не удалось получить геопозицию';
}

export function resolveCourierLocationChannel(mockMode: boolean, socketConnected: boolean): CourierLocationChannel {
  if (mockMode) return 'mock';
  return socketConnected ? 'socket' : 'rest';
}

export function useCourierLocation(ctx: { tenantSlug?: string } = {}) {
  const realtime = useRealtimeStore();
  const active = ref(false);
  const last = ref<CourierLocation | null>(null);
  const error = ref<string | null>(null);
  /** REST-фолбэк сработал — показываем пояснение в UI. */
  const fallback = ref(false);
  let watchId: number | null = null;
  let lastSentAt = 0;
  let deliveryId = '';
  /** F8: таймер watchdog (ждём первый колбэк позиции при permission='prompt'). */
  let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  function clearWatchdog(): void {
    if (watchdogTimer !== null) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  }

  function stop(): void {
    clearWatchdog();
    if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
    }
    watchId = null;
    active.value = false;
  }

  /** F8: watchdog — колбэка нет COURIER_GEO_WATCHDOG_MS → браузер ждёт разрешения. */
  function startWatchdog(): void {
    clearWatchdog();
    watchdogTimer = setTimeout(() => {
      watchdogTimer = null;
      error.value = 'Браузер ждёт разрешения — подтвердите доступ к геолокации';
      stop();
    }, COURIER_GEO_WATCHDOG_MS);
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
      const mockMode = isMockMode();
      if (!mockMode) realtime.connectStaff(ctx.tenantSlug ?? '');
      const channel = resolveCourierLocationChannel(mockMode, realtime.isConnected('staff'));
      fallback.value = channel === 'rest';
      if (channel === 'socket') {
        realtime.emitStaff('courier:location', { deliveryId, lat, lon });
        last.value = point;
      } else {
        // mock или отсутствие socket: REST пишет тот же Redis-key и делает
        // проекцию в /client — позиция не теряется при нестабильной связи.
        const saved = await courierApi.publishLocation(deliveryId, { lat, lon }, ctx.tenantSlug);
        last.value = saved;
      }
      error.value = null;
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось отправить геопозицию';
    }
  }

  /**
   * F8: старт с пре-проверкой разрешения. При явном отказе watch не запускаем
   * (ошибка сразу); при 'prompt' — watchdog ~15 с (браузер ждёт ответа на
   * permission-prompt, колбэки не приходят); иначе — как раньше.
   */
  async function start(id: string): Promise<void> {
    if (!import.meta.client || typeof navigator === 'undefined' || !navigator.geolocation) {
      error.value = 'Геолокация недоступна в этом браузере';
      return;
    }
    deliveryId = id;
    lastSentAt = 0; // первая публикация — сразу
    active.value = true;
    error.value = null;

    let permission: GeolocationPermissionState = 'unsupported';
    if (typeof navigator.permissions?.query === 'function') {
      try {
        permission = geolocationPermissionState(await navigator.permissions.query({ name: 'geolocation' }));
      } catch {
        permission = 'unsupported';
      }
    }
    if (permission === 'denied') {
      error.value = 'Геолокация запрещена — разрешите доступ к местоположению в браузере';
      active.value = false;
      return;
    }

    watchId = navigator.geolocation.watchPosition(
      (position) => {
        // F8: позиция пришла — ожидание закончено, watchdog не нужен.
        clearWatchdog();
        void publish(position.coords.latitude, position.coords.longitude);
      },
      // F3: ошибка видна в UI (courier-location-error) — состояние «ожидание» не висит.
      (cause) => {
        error.value = courierGeoErrorText(cause);
        stop();
      },
      { enableHighAccuracy: false, maximumAge: 30_000, timeout: 10_000 },
    );

    if (permission === 'prompt') startWatchdog();
  }

  onScopeDispose(stop);

  return { active, last, error, fallback, start, stop };
}
