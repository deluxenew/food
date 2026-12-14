/**
 * Фабрика socket.io-клиента: одно соединение на скоуп (namespace).
 * Только client (вызывается из плагина/стора; SSR не использует).
 *
 * Протокол (backend docs/realtime.md):
 *  - сервер каждые 15 с шлёт hb:ping {seq, t} — обязаны ответить hb:ack {seq};
 *    2 пропуска подряд → error:heartbeat + дисконнект сервера;
 *  - после реконнекта отправляем sync:resume {sequence} (курсор — последний
 *    видемый sequence из live-пayload'ов);
 *  - error:auth — невалидный handshake (персонал на /client, протухший токен);
 *  - sync:events {events: [...]} — догоняющие события после resume.
 */

import { io, type Socket } from 'socket.io-client';
import type { RealtimeScope } from '../../types/realtime';

/** Колбэки жизненного цикла сокета (стор диспатчит дальше). */
export interface RealtimeSocketCallbacks {
  /** Все входящие события, включая sync:events и error:*. */
  onEvent: (event: string, payload: unknown) => void;
  onConnected: () => void;
  onDisconnected: () => void;
  onConnectError: (message: string) => void;
}

export interface RealtimeSocketOptions {
  scope: RealtimeScope;
  /** Origin HTTP-сервера backend (http://host:4000), без пути /api/v1. */
  origin: string;
  /** Handshake auth: {token} (staff/platform) или {tenantSlug, orderId?, orderToken} (/client). */
  auth: Record<string, unknown>;
  /**
   * Курсор resync. Функция (а не число): после реконнекта курсор мог
   * продвинуться событиями до разрыва — читаем актуальное значение.
   */
  getCursor: () => number;
  callbacks: RealtimeSocketCallbacks;
}

/**
 * Создаёт и настраивает сокет. Первичный connect с нулевым курсором не делает
 * sync:resume (стартовые данные страницы приходят через REST — не реплейсим всю историю).
 */
export function createRealtimeSocket(options: RealtimeSocketOptions): Socket {
  const { scope, origin, auth, getCursor, callbacks } = options;

  const socket = io(`${origin}/${scope}`, {
    auth,
    // websocket первым (быстрее), polling как фолбэк (прокси/firewall).
    transports: ['websocket', 'polling'],
    timeout: 10_000,
    reconnection: true,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 10_000,
  });

  // Heartbeat: hb:ping {seq} → hb:ack {seq} с тем же seq (иначе сервер кикнет).
  socket.on('hb:ping', (ping: unknown) => {
    const seq = (ping as { seq?: unknown } | null)?.seq;
    if (typeof seq === 'number') socket.emit('hb:ack', { seq });
  });

  socket.on('connect', () => {
    const cursor = getCursor();
    if (cursor > 0) socket.emit('sync:resume', { sequence: cursor });
    callbacks.onConnected();
  });

  socket.on('disconnect', () => callbacks.onDisconnected());
  socket.on('connect_error', (err: unknown) => {
    callbacks.onConnectError(err instanceof Error ? err.message : String(err));
  });

  // Пробрасываем всё (доменные события + sync:events + error:*): диспатч — в сторе.
  socket.onAny((event: string, payload: unknown) => callbacks.onEvent(event, payload));

  return socket;
}