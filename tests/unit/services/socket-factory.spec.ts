/**
 * Юнит-тесты фабрики realtime-сокетов: URL/auth handshake, heartbeat
 * (hb:ping → hb:ack с тем же seq), sync:resume при курсоре > 0, проброс
 * всех событий через onAny. socket.io-client целиком замокан.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createRealtimeSocket, type RealtimeSocketCallbacks } from '../../../app/services/realtime/socket-factory';

/* eslint-disable @typescript-eslint/no-explicit-any -- мок-хендлеры socket.io повторяют его сигнатуры. */
type Handler = (...args: any[]) => void;
/* eslint-enable @typescript-eslint/no-explicit-any */

const fake = vi.hoisted(() => {
  const state: {
    onCalls: Array<[string, Handler]>;
    anyHandlers: Handler[];
    emits: Array<{ event: string; args: unknown[] }>;
    closeCalls: number;
    lastUrl: string | null;
    lastOpts: unknown;
  } = { onCalls: [], anyHandlers: [], emits: [], closeCalls: 0, lastUrl: null, lastOpts: null };

  const socket = {
    on: (event: string, handler: Handler) => void state.onCalls.push([event, handler]),
    onAny: (handler: Handler) => void state.anyHandlers.push(handler),
    emit: (event: string, ...args: unknown[]) => void state.emits.push({ event, args }),
    close: () => void (state.closeCalls += 1),
  };

  const io = (url: string, opts: unknown) => {
    state.lastUrl = url;
    state.lastOpts = opts;
    return socket;
  };

  return { state, io };
});

vi.mock('socket.io-client', () => ({ io: fake.io }));

function makeCallbacks(): RealtimeSocketCallbacks & { events: Array<{ event: string; payload: unknown }> } {
  const events: Array<{ event: string; payload: unknown }> = [];
  return {
    events,
    onEvent: (event, payload) => void events.push({ event, payload }),
    onConnected: () => undefined,
    onDisconnected: () => undefined,
    onConnectError: () => undefined,
  };
}

/** Найти handler по имени зарегистрированного события. */
function handler(event: string): Handler {
  const found = fake.state.onCalls.find(([name]) => name === event);
  if (!found) throw new Error(`handler ${event} not registered`);
  return found[1];
}

beforeEach(() => {
  fake.state.onCalls = [];
  fake.state.anyHandlers = [];
  fake.state.emits = [];
  fake.state.closeCalls = 0;
  fake.state.lastUrl = null;
  fake.state.lastOpts = null;
});

describe('socket-factory (realtime)', () => {
  it('URL = origin + namespace, auth и transports пробрасываются в io()', () => {
    createRealtimeSocket({
      scope: 'staff',
      origin: 'http://backend.test:4000',
      auth: { token: 'jwt-1' },
      getCursor: () => 0,
      callbacks: makeCallbacks(),
    });

    expect(fake.state.lastUrl).toBe('http://backend.test:4000/staff');
    expect(fake.state.lastOpts).toMatchObject({
      auth: { token: 'jwt-1' },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
  });

  it('hb:ping → hb:ack с тем же seq (протокол heartbeat backend)', () => {
    createRealtimeSocket({
      scope: 'staff',
      origin: 'http://backend.test:4000',
      auth: { token: 'jwt-1' },
      getCursor: () => 0,
      callbacks: makeCallbacks(),
    });

    handler('hb:ping')({ seq: 7, t: 123 });
    expect(fake.state.emits).toContainEqual({ event: 'hb:ack', args: [{ seq: 7 }] });

    // Пинг без числового seq — ack не отправляем (контракт seq обязателен).
    fake.state.emits.length = 0;
    handler('hb:ping')({ seq: 'x' });
    expect(fake.state.emits).toHaveLength(0);
  });

  it('connect при курсоре 0 НЕ шлёт sync:resume (стартовые данные — через REST)', () => {
    createRealtimeSocket({
      scope: 'client',
      origin: 'http://backend.test:4000',
      auth: { tenantSlug: 'demo-shaurma', orderId: 'o1', orderToken: 'tok' },
      getCursor: () => 0,
      callbacks: makeCallbacks(),
    });

    handler('connect')();
    expect(fake.state.emits.filter((e) => e.event === 'sync:resume')).toHaveLength(0);
  });

  it('connect при курсоре > 0 шлёт sync:resume с актуальным значением getCursor()', () => {
    let cursor = 41;
    createRealtimeSocket({
      scope: 'staff',
      origin: 'http://backend.test:4000',
      auth: { token: 'jwt-1' },
      getCursor: () => cursor,
      callbacks: makeCallbacks(),
    });

    // Курсор продвигается событиями до разрыва — reconnect читает актуальный.
    cursor = 57;
    handler('connect')();
    expect(fake.state.emits).toContainEqual({ event: 'sync:resume', args: [{ sequence: 57 }] });
  });

  it('onAny пробрасывает все события (доменные + sync:events + error:*)', () => {
    const callbacks = makeCallbacks();
    createRealtimeSocket({
      scope: 'staff',
      origin: 'http://backend.test:4000',
      auth: { token: 'jwt-1' },
      getCursor: () => 0,
      callbacks,
    });

    fake.state.anyHandlers[0]!('order:created', { orderId: 'o1', sequence: 12 });
    fake.state.anyHandlers[0]!('error:auth', undefined);

    expect(callbacks.events).toEqual([
      { event: 'order:created', payload: { orderId: 'o1', sequence: 12 } },
      { event: 'error:auth', payload: undefined },
    ]);
  });
});