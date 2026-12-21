import { beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Выбор канала публикации геопозиции: mock-репозиторий / socket /staff /
 * REST-фолбэк при отсутствии соединения. Проверяем чистое правило без браузера.
 */
vi.mock('../../../app/services/api/endpoints/courier', () => ({ courierApi: {} }));
vi.mock('../../../app/stores/realtime', () => ({ useRealtimeStore: () => ({}) }));
vi.mock('../../../app/services/mock/mockMode', () => ({ isMockMode: () => false }));

let resolveChannel: typeof import('../../../app/composables/domain/delivery/useCourierLocation').resolveCourierLocationChannel;

beforeAll(async () => {
  resolveChannel = (await import('../../../app/composables/domain/delivery/useCourierLocation')).resolveCourierLocationChannel;
});

describe('resolveCourierLocationChannel', () => {
  it('mock-режим всегда идёт в репозиторий, не в real API', () => {
    expect(resolveChannel(true, false)).toBe('mock');
    expect(resolveChannel(true, true)).toBe('mock');
  });

  it('real-режим: socket при подключении, REST при отсутствии соединения', () => {
    expect(resolveChannel(false, true)).toBe('socket');
    expect(resolveChannel(false, false)).toBe('rest');
  });
});
