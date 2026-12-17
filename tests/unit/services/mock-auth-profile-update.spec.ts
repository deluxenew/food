import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * B3: mock-паритет PATCH /auth/me (authRepository.updateProfile).
 * Правила как на backend (B1/B2): белый список, гейт currentPassword при
 * смене email/phone у аккаунта С паролем, глобальная уникальность (демо-
 * аккаунты + зарегистрированные клиенты) → CONFLICT с details.field,
 * пустое тело → VALIDATION_ERROR, нет сессии → UNAUTHORIZED.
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

beforeEach(() => {
  store.clear();
  readSessionCookieSpy.mockReset();
  writeSessionCookieSpy.mockReset();
});

describe('authRepository.updateProfile (B3 mock-паритет)', () => {
  it('name-only — без пароля, сессия обновляется в cookie', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const user = await authRepository.updateProfile({ name: 'Иван П.' });
    expect(user.name).toBe('Иван П.');
    expect(user.email).toBe('ivan@example.com');
    // Обновлённый user уходит в cookie (me() читает оттуда).
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
    const written = writeSessionCookieSpy.mock.calls[0]?.[0] as AuthSession;
    expect(written.user.name).toBe('Иван П.');
  });

  it('смена email/phone с currentPassword — успех (нормализация)', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const user = await authRepository.updateProfile({
      email: ' New@Example.com ',
      phone: '+7 (900) 123-45-68',
      currentPassword: 'любой-непустой',
    });
    expect(user.email).toBe('new@example.com');
    expect(user.phone).toBe('+79001234568');
  });

  it('гость (hasPassword=false) меняет email без пароля — успех', async () => {
    readSessionCookieSpy.mockReturnValue(
      withSession(baseUser({ hasPassword: false, email: 'guest@example.com', phone: null })),
    );
    const user = await authRepository.updateProfile({ email: 'guest2@example.com' });
    expect(user.email).toBe('guest2@example.com');
  });

  it('аккаунт С паролем меняет email без currentPassword → 401 (гейт)', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(authRepository.updateProfile({ email: 'new@example.com' }));
    expect(error.status).toBe(401);
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('занятый email (клиент) → CONFLICT 409 с details.field=email', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    store.set(
      'mock-clients',
      JSON.stringify([
        { id: 'usr-cli-2', name: 'Другой', email: 'taken@example.com', phone: '+79007654321', password: 'x', tenantSlug: 'demo-shaurma' },
      ]),
    );
    const error = await expectMockError(
      authRepository.updateProfile({ email: 'taken@example.com', currentPassword: 'x' }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe('CONFLICT');
    expect(error.details).toEqual({ field: 'email' });
  });

  it('занятый email (демо owner@) → CONFLICT с details.field=email', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(
      authRepository.updateProfile({ email: 'owner@example.local', currentPassword: 'x' }),
    );
    expect(error.status).toBe(409);
    expect(error.details).toEqual({ field: 'email' });
  });

  it('занятый телефон → CONFLICT 409 с details.field=phone', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    store.set(
      'mock-clients',
      JSON.stringify([
        { id: 'usr-cli-2', name: 'Другой', email: 'other@example.com', phone: '+79007654321', password: 'x', tenantSlug: 'demo-shaurma' },
      ]),
    );
    const error = await expectMockError(
      authRepository.updateProfile({ phone: '+79007654321', currentPassword: 'x' }),
    );
    expect(error.status).toBe(409);
    expect(error.details).toEqual({ field: 'phone' });
  });

  it('пустое тело → VALIDATION_ERROR 422', async () => {
    readSessionCookieSpy.mockReturnValue(withSession(baseUser()));
    const error = await expectMockError(authRepository.updateProfile({}));
    expect(error.status).toBe(422);
  });

  it('нет сессии → UNAUTHORIZED 401', async () => {
    readSessionCookieSpy.mockReturnValue(null);
    const error = await expectMockError(authRepository.updateProfile({ name: 'X' }));
    expect(error.status).toBe(401);
  });
});
