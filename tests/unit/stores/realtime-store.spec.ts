import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useRealtimeStore } from '../../../app/stores/realtime';
import { createRealtimeSocket } from '../../../app/services/realtime/socket-factory';
import { readSessionCookie } from '../../../app/services/api/cookies';
import { refreshAccessToken } from '../../../app/services/api/interceptors';
import type { AuthSession } from '../../../app/types/domains/auth';
import type { RealtimeSocketOptions, RealtimeScope } from '../../../app/services/realtime/socket-factory';

/**
 * N2: realtime-стор — cap auth-ретраев. error:auth → refresh → reconnect,
 * но не более 2 ретраев на скоуп; счётчик сбрасывается при успешном connect
 * и при disconnect. Сокеты/refresh/cookies — моки; Pinia активна.
 */

vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: vi.fn(() => null),
}));

vi.mock('../../../app/services/api/interceptors', () => ({
  refreshAccessToken: vi.fn(async () => null),
}));

vi.mock('../../../app/services/realtime/socket-factory', () => ({
  createRealtimeSocket: vi.fn(() => ({ close: vi.fn() })),
}));

type Globals = typeof globalThis & {
  window?: { location: { origin: string } };
  useRuntimeConfig?: () => { public: { apiBaseUrl: string } };
};

const g = globalThis as Globals;

const SESSION: AuthSession = {
  accessToken: 'token-1',
  refreshToken: 'refresh-1',
  user: {
    id: 'usr-1',
    name: 'Owner',
    email: 'owner@example.local',
    phone: null,
    role: 'tenant_owner',
    tenantSlug: 'demo-shaurma',
    hasPassword: true,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  expiresAt: '2026-01-01T00:15:00.000Z',
};

function staffParams() {
  return {
    scope: 'staff' as RealtimeScope,
    cursorKey: 'sp_rt_seq_staff',
    buildAuth: () => ({ token: SESSION.accessToken }),
  };
}

function lastSocketOptions(): RealtimeSocketOptions {
  const calls = vi.mocked(createRealtimeSocket).mock.calls;
  return calls[calls.length - 1]![0];
}

beforeEach(() => {
  g.window = { location: { origin: 'http://app.test' } };
  g.useRuntimeConfig = () => ({ public: { apiBaseUrl: 'http://backend.test/api/v1' } });
  setActivePinia(createPinia());
  vi.mocked(createRealtimeSocket).mockClear();
  vi.mocked(refreshAccessToken).mockClear();
  vi.mocked(readSessionCookie).mockReset();
  vi.mocked(readSessionCookie).mockReturnValue(null);
  // Служебный счётчик authRetries — module-level; disconnect обнуляет его.
  useRealtimeStore().disconnect('staff');
});

afterEach(() => {
  delete g.window;
  delete g.useRuntimeConfig;
});

describe('realtime store: error:auth и refresh (N2)', () => {
  it('гость (нет сессии) — error:auth не запускает refresh', async () => {
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff');
    expect(refreshAccessToken).not.toHaveBeenCalled();
    expect(store.status['staff']).toBe('error');
    expect(store.lastError).toBe('REALTIME_AUTH');
  });

  it('S3: real-сессия без JS-токена (есть user) — refresh запускается cookie-путь', async () => {
    vi.mocked(readSessionCookie).mockReturnValue({ accessToken: '', user: SESSION.user, expiresAt: '' });
    vi.mocked(refreshAccessToken).mockResolvedValue({ ...SESSION, accessToken: 'token-2' });
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff');
    // Токен не передаётся (undefined) — refresh идёт через httpOnly-cookie backend.
    expect(refreshAccessToken).toHaveBeenCalledWith(undefined);
    expect(createRealtimeSocket).toHaveBeenCalledTimes(2); // первичный + ретрай
  });

  it('error:auth → refresh → пересоздание сокета (один ретрай)', async () => {
    vi.mocked(readSessionCookie).mockReturnValue(SESSION);
    vi.mocked(refreshAccessToken).mockResolvedValue({ ...SESSION, accessToken: 'token-2' });
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff');
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(createRealtimeSocket).toHaveBeenCalledTimes(2); // первичный + ретрай
    expect(store.status['staff']).toBe('connecting');
  });

  it('кап 2: третий error:auth останавливает refresh-шторм', async () => {
    vi.mocked(readSessionCookie).mockReturnValue(SESSION);
    vi.mocked(refreshAccessToken).mockResolvedValue({ ...SESSION, accessToken: 'token-2' });
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff'); // ретрай 1
    await store.handleAuthFailure('staff'); // ретрай 2
    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(createRealtimeSocket).toHaveBeenCalledTimes(3);
    await store.handleAuthFailure('staff'); // кап исчерпан
    expect(refreshAccessToken).toHaveBeenCalledTimes(2); // refresh больше не зовётся
    expect(createRealtimeSocket).toHaveBeenCalledTimes(3);
    expect(store.lastError).toBe('REALTIME_AUTH_CAP');
  });

  it('успешный connect сбрасывает счётчик — следующий ретрай разрешён', async () => {
    vi.mocked(readSessionCookie).mockReturnValue(SESSION);
    vi.mocked(refreshAccessToken).mockResolvedValue({ ...SESSION, accessToken: 'token-2' });
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff'); // ретрай 1
    lastSocketOptions().callbacks.onConnected();
    expect(store.status['staff']).toBe('connected');
    await store.handleAuthFailure('staff'); // счётчик сброшен → ретрай снова разрешён
    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(createRealtimeSocket).toHaveBeenCalledTimes(3);
  });

  it('disconnect сбрасывает счётчик', async () => {
    vi.mocked(readSessionCookie).mockReturnValue(SESSION);
    vi.mocked(refreshAccessToken).mockResolvedValue({ ...SESSION, accessToken: 'token-2' });
    const store = useRealtimeStore();
    store.open('staff', staffParams());
    await store.handleAuthFailure('staff'); // ретрай 1
    store.disconnect('staff'); // сознательное закрытие — счётчик обнулён
    await store.handleAuthFailure('staff'); // снова разрешён (params уже забыты — только refresh)
    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
  });

  it('нет auth и нет refresh → REALTIME_NO_AUTH (без сокета)', () => {
    const store = useRealtimeStore();
    store.open('staff', { scope: 'staff', cursorKey: 'k', buildAuth: () => null });
    expect(store.status['staff']).toBe('error');
    expect(store.lastError).toBe('REALTIME_NO_AUTH');
    expect(createRealtimeSocket).not.toHaveBeenCalled();
  });
});