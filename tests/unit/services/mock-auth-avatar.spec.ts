import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * O1: mock-паритет POST /auth/avatar (authRepository.uploadAvatar):
 *  - нет сессии → UNAUTHORIZED 401;
 *  - MIME-whitelist jpeg/png/webp → FILE_TYPE_INVALID 415;
 *  - размер ≤5 МБ → FILE_TOO_LARGE 413;
 *  - успех: data URL в user, cookie + реестр refresh-токенов обновлены,
 *    аватар записан в реестр mock-avatars;
 *  - me() накладывает аватар из реестра (cookie может не влезть с крупным URL).
 */

const { readSessionCookieSpy, writeSessionCookieSpy } = vi.hoisted(() => ({
  readSessionCookieSpy: vi.fn(),
  writeSessionCookieSpy: vi.fn(),
}));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: readSessionCookieSpy,
  writeSessionCookie: writeSessionCookieSpy,
}));

/** In-memory sessionStorage — в Node его нет, мок живёт только в браузере. */
const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, String(value)),
});

function baseUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'usr-1',
    name: 'Иван',
    email: 'ivan@example.com',
    phone: '+79001234567',
    role: 'client',
    tenantSlug: 'demo-shaurma',
    hasPassword: true,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function withSession(user: AuthUser): AuthSession {
  return { accessToken: 'a', refreshToken: 'r-1', user, expiresAt: '' };
}

/** Ошибка mock-репозитория (форма ApiError: code/status/details). */
async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code: string; status?: number; details?: unknown };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

/** Файл с заданными MIME и размером (Node 20+: File — глобал). */
function makeFile(name: string, type: string, sizeBytes: number): File {
  return new File([new Uint8Array(sizeBytes)], name, { type });
}

const PNG_1PX = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

beforeEach(() => {
  store.clear();
  readSessionCookieSpy.mockReset();
  writeSessionCookieSpy.mockReset();
});

describe('authRepository.uploadAvatar (O1 mock-паритет)', () => {
  it('нет сессии → UNAUTHORIZED 401', async () => {
    readSessionCookieSpy.mockReturnValue(null);
    const error = await expectMockError(authRepository.uploadAvatar(makeFile('a.png', 'image/png', 16)));
    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('вне whitelist MIME → FILE_TYPE_INVALID 415', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(authRepository.uploadAvatar(makeFile('a.txt', 'text/plain', 16)));
    expect(error.status).toBe(415);
    expect(error.code).toBe('FILE_TYPE_INVALID');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('пустой MIME → FILE_TYPE_INVALID 415', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(authRepository.uploadAvatar(makeFile('a', '', 16)));
    expect(error.status).toBe(415);
    expect(error.code).toBe('FILE_TYPE_INVALID');
  });

  it('файл >5 МБ → FILE_TOO_LARGE 413', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(
      authRepository.uploadAvatar(makeFile('big.png', 'image/png', 5 * 1024 * 1024 + 1)),
    );
    expect(error.status).toBe(413);
    expect(error.code).toBe('FILE_TOO_LARGE');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('png ≤5 МБ — успех: data URL, cookie и реестр токенов обновлены', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    store.set(
      'mock-refresh-tokens',
      JSON.stringify([{ token: 'r-1', user }]),
    );

    const result = await authRepository.uploadAvatar(new File([PNG_1PX], 'a.png', { type: 'image/png' }));

    expect(result.avatarUrl).toMatch(/^data:image\/png;base64,/);
    expect(result.id).toBe(user.id);
    // Сессия: тот же refresh-токен, обновлённый user → cookie.
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
    const written = writeSessionCookieSpy.mock.calls[0]?.[0] as AuthSession;
    expect(written.refreshToken).toBe('r-1');
    expect(written.user.avatarUrl).toBe(result.avatarUrl);
    // Реестр refresh-токенов: user обновлён.
    const tokens = JSON.parse(store.get('mock-refresh-tokens') ?? '[]') as Array<{ user: AuthUser }>;
    expect(tokens[0]?.user.avatarUrl).toBe(result.avatarUrl);
    // Реестр аватаров: слот пользователя записан.
    const avatars = JSON.parse(store.get('mock-avatars') ?? '[]') as Array<{ userId: string }>;
    expect(avatars).toHaveLength(1);
    expect(avatars[0]?.userId).toBe(user.id);
  });

  it('повторная загрузка — слот перезаписывается (один запись на пользователя)', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    await authRepository.uploadAvatar(new File([PNG_1PX], 'a.png', { type: 'image/png' }));
    await authRepository.uploadAvatar(new File([new Uint8Array([1, 2, 3, 4])], 'b.png', { type: 'image/png' }));
    const avatars = JSON.parse(store.get('mock-avatars') ?? '[]') as Array<{ userId: string }>;
    expect(avatars).toHaveLength(1);
  });
});

describe('authRepository.me — оверлей аватара из реестра (O1)', () => {
  it('cookie без аватара, реестр с аватаром → me() отдаёт avatarUrl', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    store.set('mock-avatars', JSON.stringify([{ userId: user.id, dataUrl: 'data:image/png;base64,AAA' }]));

    const result = await authRepository.me();
    expect(result.avatarUrl).toBe('data:image/png;base64,AAA');
    expect(result.id).toBe(user.id);
  });

  it('реестр пуст → me() отдаёт user сессии как есть', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const result = await authRepository.me();
    expect(result.avatarUrl).toBeNull();
  });
});
