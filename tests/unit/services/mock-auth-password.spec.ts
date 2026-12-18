import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * O2: mock-паритет POST /auth/password-change и /auth/password-set.
 * 401 — нет сессии/неверный текущий; 422 — гость на change, парольный на set,
 * короткий новый пароль; успех — hasPassword/hash в реестрах, чужие токены
 * пользователя гасятся (аналог чужих refresh-семей).
 */

const { readSessionCookieSpy, writeSessionCookieSpy } = vi.hoisted(() => ({
  readSessionCookieSpy: vi.fn(),
  writeSessionCookieSpy: vi.fn(),
}));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: readSessionCookieSpy,
  writeSessionCookie: writeSessionCookieSpy,
}));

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
  return { accessToken: 'a', refreshToken: 'r-current', user, expiresAt: '' };
}

async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code: string; status?: number };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

/** Реестр клиентов с текущим пользователем (пароль Old12345). */
function seedClient(user: AuthUser, password: string): void {
  store.set(
    'mock-clients',
    JSON.stringify([
      { id: user.id, name: user.name, email: user.email, phone: user.phone, password, tenantSlug: user.tenantSlug },
    ]),
  );
}

function seedTokens(users: AuthUser[]): void {
  store.set(
    'mock-refresh-tokens',
    JSON.stringify(users.map((user, i) => ({ token: i === 0 ? 'r-current' : `r-other-${i}`, user }))),
  );
}

beforeEach(() => {
  store.clear();
  readSessionCookieSpy.mockReset();
  writeSessionCookieSpy.mockReset();
});

describe('authRepository.changePassword (O2 mock-паритет)', () => {
  it('нет сессии → 401', async () => {
    readSessionCookieSpy.mockReturnValue(null);
    const error = await expectMockError(authRepository.changePassword('old', 'NewSecret123!'));
    expect(error.status).toBe(401);
    expect(error.code).toBe('UNAUTHORIZED');
  });

  it('гость → 422, текущий пароль не запрашивается', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser({ hasPassword: false })));
    const error = await expectMockError(authRepository.changePassword('anything', 'NewSecret123!'));
    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('неверный текущий пароль клиента → 401, мутаций нет', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    seedClient(user, 'Old12345');
    const error = await expectMockError(authRepository.changePassword('Wrong12345', 'NewSecret123!'));
    expect(error.status).toBe(401);
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('короткий новый пароль → 422', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    seedClient(user, 'Old12345');
    const error = await expectMockError(authRepository.changePassword('Old12345', 'short'));
    expect(error.status).toBe(422);
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('успех: пароль в реестре обновлён, чужие токены пользователя гасятся', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    seedClient(user, 'Old12345');
    seedTokens([user, baseUser({ id: 'usr-other' }), user]);

    const result = await authRepository.changePassword('Old12345', 'NewSecret123!');

    expect(result.hasPassword).toBe(true);
    const clients = JSON.parse(store.get('mock-clients') ?? '[]') as Array<{ password: string }>;
    expect(clients[0]?.password).toBe('NewSecret123!');
    // Сессия обновлена, refresh-токен тот же.
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
    const written = writeSessionCookieSpy.mock.calls[0]?.[0] as AuthSession;
    expect(written.refreshToken).toBe('r-current');
    // В реестре — текущий токен и токен ДРУГОГО пользователя; чужие токены usr-1 удалены.
    const tokens = JSON.parse(store.get('mock-refresh-tokens') ?? '[]') as Array<{ token: string; user: AuthUser }>;
    expect(tokens.map((t) => t.token)).toEqual(['r-current', 'r-other-1']);
  });

  it('F2-паритет: ручная смена гасит прежние reset-токены пользователя', async () => {
    const user = baseUser();
    readSessionCookieSpy.mockReturnValue(withSession(user));
    seedClient(user, 'Old12345');
    store.set(
      'mock-reset-tokens',
      JSON.stringify([
        { token: 'mock-reset-old', identifier: user.email, createdAt: 1 },
        { token: 'mock-reset-other', identifier: 'other@example.com', createdAt: 2 },
      ]),
    );

    await authRepository.changePassword('Old12345', 'NewSecret123!');

    const resetTokens = JSON.parse(store.get('mock-reset-tokens') ?? '[]') as Array<{ token: string }>;
    expect(resetTokens.map((t) => t.token)).toEqual(['mock-reset-other']);
    // Прежняя ссылка больше не работает.
    await expect(authRepository.resetPassword('mock-reset-old', 'Whatever123!')).rejects.toThrow(
      'Ссылка сброса недействительна',
    );
  });
});

describe('authRepository.setPassword (O2 mock-паритет)', () => {
  it('парольный аккаунт → 422', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(authRepository.setPassword('NewSecret123!'));
    expect(error.status).toBe(422);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('короткий пароль → 422', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser({ hasPassword: false })));
    const error = await expectMockError(authRepository.setPassword('short'));
    expect(error.status).toBe(422);
  });

  it('успех: hasPassword=true, клиент с паролем, чужие токены гасятся, вход по паролю возможен', async () => {
    const guest = baseUser({ hasPassword: false });
    readSessionCookieSpy.mockReturnValue(withSession(guest));
    seedTokens([guest, guest]);

    const result = await authRepository.setPassword('NewSecret123!');

    expect(result.hasPassword).toBe(true);
    const written = writeSessionCookieSpy.mock.calls[0]?.[0] as AuthSession;
    expect(written.user.hasPassword).toBe(true);
    const clients = JSON.parse(store.get('mock-clients') ?? '[]') as Array<{ id: string; password: string }>;
    expect(clients).toHaveLength(1);
    expect(clients[0]).toMatchObject({ id: guest.id, password: 'NewSecret123!' });
    const tokens = JSON.parse(store.get('mock-refresh-tokens') ?? '[]') as Array<{ token: string }>;
    expect(tokens.map((t) => t.token)).toEqual(['r-current']);
    // После апгрейда mock-вход по телефону+паролю работает.
    const session = await authRepository.login({ phone: guest.phone!, password: 'NewSecret123!' });
    expect(session.user.hasPassword).toBe(true);
  });
});

describe('authRepository.resetPassword (F2-паритет)', () => {
  it('успех: все reset-токены пользователя мертвы, его refresh-сессии отозваны', async () => {
    const user = baseUser();
    seedClient(user, 'Old12345');
    seedTokens([user, baseUser({ id: 'usr-other' })]);
    store.set(
      'mock-reset-tokens',
      JSON.stringify([
        { token: 'mock-reset-1', identifier: user.email, createdAt: 1 },
        { token: 'mock-reset-2', identifier: user.email, createdAt: 2 },
      ]),
    );

    await authRepository.resetPassword('mock-reset-1', 'BrandNew123!');

    expect(JSON.parse(store.get('mock-reset-tokens') ?? '[]')).toEqual([]);
    const refreshTokens = JSON.parse(store.get('mock-refresh-tokens') ?? '[]') as Array<{ token: string }>;
    expect(refreshTokens.map((t) => t.token)).toEqual(['r-other-1']);
    await expect(authRepository.resetPassword('mock-reset-2', 'Whatever123!')).rejects.toThrow(
      'Ссылка сброса недействительна',
    );
  });
});
