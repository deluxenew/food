import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  REFRESH_COOKIE,
  SESSION_COOKIE,
  readSessionCookie,
  writeSessionCookie,
} from '../../../app/services/api/cookies';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * N1: разделение cookie-сессии. sp_session (15 мин) хранит только access-часть,
 * user и refreshToken живут в sp_refresh (7 дней) — истечение access-токена
 * не роняет сессию. Плюс mock-реестр refresh-токенов (ротация, TTL 15 мин).
 */

type Globals = typeof globalThis & {
  useCookie?: <T>(name: string) => { value: T | null };
  sessionStorage?: Storage;
};

const g = globalThis as Globals;

/** Упрощённая cookie-jar для useCookie в node-окружении (JSON-серилизация). */
let jar: Map<string, string>;

beforeEach(() => {
  jar = new Map();
  g.useCookie = <T>(name: string) => ({
    get value(): T | null {
      const raw = jar.get(name);
      return raw === undefined ? null : (JSON.parse(raw) as T);
    },
    set value(v: T | null) {
      if (v === null) jar.delete(name);
      else jar.set(name, JSON.stringify(v));
    },
  });
});

afterEach(() => {
  delete g.useCookie;
});

const USER: AuthUser = {
  id: 'usr-1',
  name: 'Demo Owner',
  email: 'owner@example.local',
  phone: null,
  role: 'tenant_owner',
  tenantSlug: 'demo-shaurma',
  hasPassword: true,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SESSION: AuthSession = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user: USER,
  expiresAt: '2026-01-01T00:15:00.000Z',
};

describe('cookie-сессия (N1)', () => {
  it('writeSessionCookie: user в sp_refresh, в sp_session только access-часть', () => {
    writeSessionCookie(SESSION);
    const sessionBody = JSON.parse(jar.get(SESSION_COOKIE) ?? 'null') as Record<string, unknown>;
    const refreshBody = JSON.parse(jar.get(REFRESH_COOKIE) ?? 'null') as Record<string, unknown>;
    expect(sessionBody).toEqual({ accessToken: 'access-1', expiresAt: SESSION.expiresAt });
    expect(sessionBody['user']).toBeUndefined();
    expect(refreshBody['refreshToken']).toBe('refresh-1');
    expect(refreshBody['user']).toEqual(USER);
  });

  it('после истечения sp_session сессия ЖИВА через sp_refresh (accessToken пустой)', () => {
    writeSessionCookie(SESSION);
    jar.delete(SESSION_COOKIE); // maxAge истёк — cookie исчезла из браузера
    const session = readSessionCookie();
    expect(session).not.toBeNull();
    expect(session?.accessToken).toBe('');
    expect(session?.refreshToken).toBe('refresh-1');
    expect(session?.user).toEqual(USER);
  });

  it('writeSessionCookie(null) — удаляет обе cookie', () => {
    writeSessionCookie(SESSION);
    writeSessionCookie(null);
    expect(jar.has(SESSION_COOKIE)).toBe(false);
    expect(jar.has(REFRESH_COOKIE)).toBe(false);
    expect(readSessionCookie()).toBeNull();
  });

  it('нет cookie → null; sp_refresh без токена/user → null', () => {
    expect(readSessionCookie()).toBeNull();
    jar.set(REFRESH_COOKIE, JSON.stringify({ other: 'structure' }));
    expect(readSessionCookie()).toBeNull();
  });
});

describe('mock authRepository.refresh (N1-5)', () => {
  /** Реестр токенов мока живёт в sessionStorage — стбаем его в node. */
  let store: Map<string, string>;

  type StorageStub = typeof globalThis & { sessionStorage?: Storage };
  const gs = globalThis as StorageStub;

  beforeEach(() => {
    store = new Map();
    gs.sessionStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => store.clear(),
      key: () => null,
      length: 0,
    };
  });

  afterEach(() => {
    delete gs.sessionStorage;
  });

  it('refresh выдаёт ротацию: новый токен, старый гаснет, user сохраняется', async () => {
    const session = await authRepository.login({ email: 'owner@example.local', password: 'x' });
    const next = await authRepository.refresh(session.refreshToken);
    expect(next.accessToken).toBe(session.accessToken);
    expect(next.refreshToken).not.toBe(session.refreshToken);
    expect(next.user).toEqual(session.user);
    await expect(authRepository.refresh(session.refreshToken)).rejects.toThrow('REFRESH_TOKEN_INVALID');
  });

  it('expiresAt после refresh — TTL access-токена 15 минут', async () => {
    const session = await authRepository.login({ email: 'owner@example.local', password: 'x' });
    const next = await authRepository.refresh(session.refreshToken);
    const deltaMs = new Date(next.expiresAt).getTime() - Date.now();
    expect(deltaMs).toBeGreaterThan(14 * 60_000);
    expect(deltaMs).toBeLessThanOrEqual(15 * 60_000);
  });

  it('неизвестный refresh-токен → REFRESH_TOKEN_INVALID', async () => {
    await expect(authRepository.refresh('no-such-token')).rejects.toThrow('REFRESH_TOKEN_INVALID');
  });

  it('logout гасит реестр refresh-токенов', async () => {
    const session = await authRepository.login({ email: 'owner@example.local', password: 'x' });
    await authRepository.logout();
    await expect(authRepository.refresh(session.refreshToken)).rejects.toThrow('REFRESH_TOKEN_INVALID');
  });
});