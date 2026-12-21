import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * F11 (C6): ожидание ack публикации courier:location:ack {deliveryId, ok}.
 * Ack по deliveryId (ok!==false) → подтверждено; ok===false или таймаут →
 * не подтверждено; чужой deliveryId и прочие события игнорируются;
 * подписчик снимается при любом исходе (утечки нет).
 */
vi.mock('../../../app/services/api/endpoints/courier', () => ({ courierApi: {} }));
vi.mock('../../../app/stores/realtime', () => ({ useRealtimeStore: () => ({}) }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: () => false }));

let waitForAck: typeof import('../../../app/composables/domain/delivery/useCourierLocation').waitForCourierLocationAck;

beforeAll(async () => {
  waitForAck = (await import('../../../app/composables/domain/delivery/useCourierLocation')).waitForCourierLocationAck;
});

/** Тестовая шина: подписчики + эмит (зеркало realtime.on + handleEvent). */
function makeBus() {
  const listeners: ((event: string, payload: Record<string, unknown>) => void)[] = [];
  const subscribe = (listener: (event: string, payload: Record<string, unknown>) => void) => {
    listeners.push(listener);
    return () => {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    };
  };
  const emit = (event: string, payload: Record<string, unknown>) => {
    for (const listener of [...listeners]) listener(event, payload);
  };
  return { subscribe, emit, listeners };
}

describe('waitForCourierLocationAck (F11)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('ack по deliveryId → подтверждено, подписчик снят', async () => {
    const bus = makeBus();
    const wait = waitForAck(bus.subscribe, 'mct-1', 5_000);

    bus.emit('courier:location:ack', { deliveryId: 'mct-1', ok: true });

    await expect(wait).resolves.toBe(true);
    expect(bus.listeners).toHaveLength(0);
  });

  it('ack ok:false → не подтверждено', async () => {
    const bus = makeBus();
    const wait = waitForAck(bus.subscribe, 'mct-1', 5_000);

    bus.emit('courier:location:ack', { deliveryId: 'mct-1', ok: false });

    await expect(wait).resolves.toBe(false);
    expect(bus.listeners).toHaveLength(0);
  });

  it('чужой deliveryId игнорируется → таймаут', async () => {
    const bus = makeBus();
    const wait = waitForAck(bus.subscribe, 'mct-1', 5_000);

    bus.emit('courier:location:ack', { deliveryId: 'mct-2', ok: true });

    await vi.advanceTimersByTimeAsync(5_000);
    await expect(wait).resolves.toBe(false);
    expect(bus.listeners).toHaveLength(0);
  });

  it('прочие события игнорируются, затем ack подтверждает', async () => {
    const bus = makeBus();
    const wait = waitForAck(bus.subscribe, 'mct-1', 5_000);

    bus.emit('courier:location', { deliveryId: 'mct-1' });
    bus.emit('delivery:status_changed', { orderId: 'ord-1' });
    bus.emit('courier:location:ack', { deliveryId: 'mct-1' }); // без ok → ok!==false

    await expect(wait).resolves.toBe(true);
    expect(bus.listeners).toHaveLength(0);
  });

  it('нет ack → не подтверждено после таймаута, подписчик снят', async () => {
    const bus = makeBus();
    const wait = waitForAck(bus.subscribe, 'mct-1', 5_000);

    await vi.advanceTimersByTimeAsync(4_999);
    await vi.advanceTimersByTimeAsync(1);

    await expect(wait).resolves.toBe(false);
    expect(bus.listeners).toHaveLength(0);
  });
});