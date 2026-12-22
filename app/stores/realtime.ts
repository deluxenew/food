/**
 * Realtime-стор: жизненный цикл socket-соединений + шина событий.
 *
 * Модель: одно соединение на ключ скоупа — 'staff' | 'platform' |
 * 'client:<orderId>'. Сокеты НЕ в state (несериализуемы) — в module-level
 * Map. State хранит только статусы и последнюю ошибку.
 *
 * Курсор resync (sequence) персистится в localStorage:
 *  - staff/platform — один курсор на скоуп (staff сбрасывается при смене тенанта);
 *  - client — курсор на заказ (события /client адресуются подписанным заказам).
 * После реконнекта фабрика шлёт sync:resume с актуальным курсором.
 *
 * Только client: connect* — no-op на SSR и в mock-режиме.
 */

import { defineStore } from 'pinia';
import type { Socket } from 'socket.io-client';
import { createRealtimeSocket } from '../services/realtime/socket-factory';
import { readSessionCookie } from '../services/api/cookies';
import { refreshAccessToken } from '../services/api/interceptors';
import { isMockMode } from '../services/mock/mockMode';
import { isValidTenantSlug } from '../utils/tenant';
import type { RealtimeScope, RealtimeStatus, SyncEventsPayload } from '../types/realtime';

/** Подписчик шины: все события всех скоупов (фильтрует вызывающая сторона). */
export type RealtimeListener = (event: string, payload: Record<string, unknown>) => void;

interface RealtimeState {
  /** Статус по ключу скоупа ('staff' | 'platform' | 'client:<orderId>'). */
  status: Record<string, RealtimeStatus>;
  lastError: string | null;
}

/** Параметры соединения скоупа (для переподключения после error:auth). */
interface ScopeParams {
  scope: RealtimeScope;
  /** Ключ localStorage курсора. */
  cursorKey: string;
  /**
   * Собирает handshake auth; читает токен СВЕЖИМ из cookie — при retry
   * после refresh подставляется новый accessToken. null → подключаться нечем.
   */
  buildAuth: () => Record<string, unknown> | null;
}

// — Module-level состояние (вне Pinia state: сокеты несериализуемы) —

const sockets = new Map<string, Socket>();
const scopeParams = new Map<string, ScopeParams>();
let listeners: RealtimeListener[] = [];
/** In-flight refresh: параллельные error:auth не спамлят /auth/refresh. */
let refreshInFlight = false;

/**
 * N2: счётчик auth-ретраев на скоуп (вне reactive state — служебный, не UI).
 * Ограничивает цикл «error:auth → refresh → reconnect → error:auth» жёстким
 * капом: если сервер повторно отбивает handshake даже со свежим токеном,
 * бесконечный refresh-шторм останавливается. Сброс — при успешном connect
 * и при disconnect (сознательное переподключение начинается с чистого листа).
 */
const AUTH_RETRY_CAP = 2;
const authRetries = new Map<string, number>();

const STAFF_TENANT_KEY = 'sp_rt_staff_tenant';

/** Курсор staff/platform: один на скоуп. Клиентский — см. cursorKey connectClientOrder. */
function staffCursorKey(): string {
  return 'sp_rt_seq_staff';
}

function platformCursorKey(): string {
  return 'sp_rt_seq_platform';
}

function readCursor(key: string): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeCursor(key: string, value: number): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Приватный режим/квота — resync будет с нулевого курсора (полный догон).
  }
}

function readStoredTenant(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(STAFF_TENANT_KEY);
  } catch {
    return null;
  }
}

function writeStoredTenant(slug: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STAFF_TENANT_KEY, slug);
  } catch {
    /* приватный режим */
  }
}

/**
 * Origin сокета: из apiBaseUrl отбрасываем путь (/api/v1), остаётся origin.
 * Пустой base (mock) → same-origin. SSR → null (вызывающий не подключается).
 */
function realtimeOrigin(): string | null {
  if (typeof window === 'undefined') return null;
  const config = useRuntimeConfig();
  const base: unknown = config.public.apiBaseUrl;
  if (typeof base === 'string' && base.length > 0) {
    try {
      return new URL(base).origin;
    } catch {
      // Некорректный base — падаем в same-origin.
    }
  }
  return window.location.origin;
}

/** Auth для /staff и /platform: accessToken из cookie-сессии (свежий при retry). */
function sessionTokenAuth(): Record<string, unknown> | null {
  const session = readSessionCookie();
  // Пустой accessToken — access истёк: не открываем сокет, open() сделает
  // проактивный refresh и пересозвоёт open (buildAuth перечитает cookie).
  if (!session || !session.accessToken) return null;
  return { token: session.accessToken };
}

export const useRealtimeStore = defineStore('realtime', {
  state: (): RealtimeState => ({
    status: {},
    lastError: null,
  }),

  getters: {
    /** Подключён ли конкретный скоуп. */
    isConnected(state) {
      return (key: string): boolean => state.status[key] === 'connected';
    },
  },

  actions: {
    /** /staff — персонал витрины (tenant_owner/manager). Смена тенанта сбрасывает курсор. */
    connectStaff(tenantSlug: string): void {
      if (!import.meta.client || isMockMode()) return;
      if (!isValidTenantSlug(tenantSlug)) return;
      // Тенант сменился — старый курсор больше не подходит (события другого
      // тенанта): сбрасываем, чтобы resync не потерял события нового тенанта.
      if (readStoredTenant() !== tenantSlug) {
        writeCursor(staffCursorKey(), 0);
        writeStoredTenant(tenantSlug);
      }
      this.open('staff', {
        scope: 'staff',
        cursorKey: staffCursorKey(),
        buildAuth: sessionTokenAuth,
      });
    },

    /** R1.1c: отправить событие в /staff (курьер публикует courier:location). */
    emitStaff(event: string, payload: unknown): void {
      const socket = sockets.get('staff');
      if (socket?.connected) socket.emit(event, payload);
    },

    /** /platform — платформенный админ (глобальные события). */
    connectPlatform(): void {
      if (!import.meta.client || isMockMode()) return;
      this.open('platform', {
        scope: 'platform',
        cursorKey: platformCursorKey(),
        buildAuth: sessionTokenAuth,
      });
    },

    /**
     * /client — трекинг заказа гостем. Auth: CUSTOMER-JWT (вошедший клиент)
     * либо {tenantSlug, orderId, orderToken} (гость из ссылки/localStorage).
     * Курсор — на заказ (события /client адресуются подписанным заказам).
     */
    connectClientOrder(input: { tenantSlug: string; orderId: string; orderToken?: string | null }): void {
      if (!import.meta.client || isMockMode()) return;
      const { tenantSlug, orderId } = input;
      const orderToken = input.orderToken ?? null;
      this.open(`client:${orderId}`, {
        scope: 'client',
        cursorKey: `sp_rt_seq_client_${orderId}`,
        buildAuth: () => {
          const session = readSessionCookie();
          if (session && session.accessToken && session.user.role === 'client') {
            return { token: session.accessToken };
          }
          if (orderToken) return { tenantSlug, orderId, orderToken };
          return null;
        },
      });
    },

    /** Отключает и забывает скоуп (закрытие — окончательное, без авто-reconnect). */
    disconnect(key: string): void {
      const socket = sockets.get(key);
      if (socket) {
        socket.close();
        sockets.delete(key);
      }
      scopeParams.delete(key);
      authRetries.delete(key); // N2: сознательное переподключение — с чистого листа
      this.status[key] = 'idle';
    },

    /** Отключает все соединения (выход/смена роли). */
    disconnectAll(): void {
      for (const key of [...sockets.keys()]) this.disconnect(key);
    },

    /** Подписка на все события всех скоупов; возвращает off-функцию. */
    on(listener: RealtimeListener): () => void {
      listeners.push(listener);
      return () => {
        listeners = listeners.filter((entry) => entry !== listener);
      };
    },

    /** Открывает (или пересоздаёт) сокет скоупа. */
    open(key: string, params: ScopeParams): void {
      const existing = sockets.get(key);
      if (existing) {
        const status = this.status[key];
        if (status === 'connected' || status === 'connecting') return; // уже жив
        existing.close();
        sockets.delete(key);
      }
      scopeParams.set(key, params);

      const auth = params.buildAuth();
      // N1-6: access истёк (buildAuth не дал токена), но refresh жив —
      // refresh ПЕРЕД открытием сокета, иначе handshake уйдёт с пустым токеном
      // и сервер ответит error:auth (лишний round-trip). Один попыточный retry:
      // после refresh open() пересозывается со свежим токеном.
      // S3: real-refresh cookie-основанный — гейт наличие сессии (user), не JS-токена.
      if (!auth && import.meta.client && !refreshInFlight) {
        const session = readSessionCookie();
        if (session) {
          refreshInFlight = true;
          this.status[key] = 'connecting';
          void refreshAccessToken(session.refreshToken)
            .then((refreshed) => {
              if (refreshed) {
                this.open(key, params);
              } else {
                this.status[key] = 'error';
                this.lastError = 'REALTIME_AUTH';
              }
            })
            .finally(() => {
              refreshInFlight = false;
            });
          return;
        }
      }
      if (!auth) {
        this.status[key] = 'error';
        this.lastError = 'REALTIME_NO_AUTH';
        return;
      }
      const origin = realtimeOrigin();
      if (!origin) {
        this.status[key] = 'error';
        this.lastError = 'REALTIME_NO_ORIGIN';
        return;
      }

      this.status[key] = 'connecting';
      const socket = createRealtimeSocket({
        scope: params.scope,
        origin,
        auth,
        getCursor: () => readCursor(params.cursorKey),
        callbacks: {
          onConnected: () => {
            this.status[key] = 'connected';
            this.lastError = null;
            authRetries.delete(key); // N2: успешный connect — счётчик обнулён
          },
          onDisconnected: () => {
            // Socket.io сам переподключится; статус — idle до reconnect.
            if (sockets.get(key) === socket) this.status[key] = 'idle';
          },
          onConnectError: (message: string) => {
            this.lastError = message;
          },
          onEvent: (event: string, payload: unknown) => {
            this.handleEvent(key, event, payload);
          },
        },
      });
      sockets.set(key, socket);
    },

    /**
     * Диспатч входящего события: курсоры (sequence), sync:events, error:*,
     * затем шина подписчиков. error:auth — полный стоп + refresh-ретрай.
     */
    handleEvent(key: string, event: string, payload: unknown): void {
      if (event === 'error:auth') {
        void this.handleAuthFailure(key);
        return; // подписчикам не пробрасываем — статус покрывает
      }
      if (event === 'error:heartbeat') {
        // Сервер кикнул за пропущенные hb:ack — socket.io переподключится сам.
        this.lastError = 'REALTIME_HEARTBEAT';
      }
      if (event === 'error:sync') {
        this.lastError = 'REALTIME_SYNC';
      }

      const params = scopeParams.get(key);
      if (event === 'sync:events' && params) {
        const rows = (payload as SyncEventsPayload | null)?.events;
        if (Array.isArray(rows) && rows.length > 0) {
          const last = rows[rows.length - 1];
          if (typeof last?.sequence === 'number') {
            writeCursor(params.cursorKey, Math.max(readCursor(params.cursorKey), last.sequence));
          }
        }
      }

      // Live-пayload несёт sequence — запоминаем максимум как курсор resync.
      const seq = (payload as { sequence?: unknown } | null)?.sequence;
      if (params && typeof seq === 'number') {
        writeCursor(params.cursorKey, Math.max(readCursor(params.cursorKey), seq));
      }

      const record = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
      for (const listener of [...listeners]) listener(event, record);
    },

    /**
     * error:auth: закрываем сокет окончательно (авто-reconnect с тем же
     * протухшим токеном бессмысленен), пробуем refresh и один ретрай.
     * N2: не более AUTH_RETRY_CAP ретраев на скоуп — если сервер снова
     * отбивает handshake со свежим токеном, refresh-шторм останавливается.
     */
    async handleAuthFailure(key: string): Promise<void> {
      this.status[key] = 'error';
      this.lastError = 'REALTIME_AUTH';
      const socket = sockets.get(key);
      if (socket) {
        socket.close();
        sockets.delete(key);
      }
      if (refreshInFlight) return;
      const attempts = (authRetries.get(key) ?? 0) + 1;
      if (attempts > AUTH_RETRY_CAP) {
        // Кап исчерпан: не refresh'им, ждём сознательного переподключения
        // (disconnect/connect сбрасывают счётчик).
        authRetries.delete(key);
        this.lastError = 'REALTIME_AUTH_CAP';
        return;
      }
      authRetries.set(key, attempts);
      const session = readSessionCookie();
      if (!session) return; // гость — сессии нет, refresh нечего делать
      refreshInFlight = true;
      try {
        const refreshed = await refreshAccessToken(session.refreshToken);
        if (!refreshed) return;
        const params = scopeParams.get(key);
        if (params) this.open(key, params); // buildAuth перечитает свежий токен
      } finally {
        refreshInFlight = false;
      }
    },
  },
});