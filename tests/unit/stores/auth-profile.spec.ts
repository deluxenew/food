import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '../../../app/stores/auth';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * B4: экшены профиля в auth-store (updateProfile/refreshUser).
 * authApi и cookie замоканы. Проверяем: при успешном update сессия мерджится
 * (токены/expiresAt НЕ меняются, cookie переписывается), ошибка (конфликт/гейт)
 * не мутирует состояние и пробрасывается, refreshUser обновляет user,
 * без сессии — no-op.
 */

const { authApiMock, writeSessionCookieSpy } = vi.hoisted(() => ({
  authApiMock: {
    updateProfile: vi.fn(),
    me: vi.fn(),
    uploadAvatar: vi.fn(),
    changePassword: vi.fn(),
    setPassword: vi.fn(),
  },
  writeSessionCookieSpy: vi.fn(),
}));
vi.mock('../../../app/services/api/endpoints/auth', () => ({ authApi: authApiMock }));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: vi.fn(() => null),
  writeSessionCookie: writeSessionCookieSpy,
}));

const EXPIRES = '2026-12-17T00:15:00.000Z';

function user(overrides: Partial<AuthUser> = {}): AuthUser {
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

function session(): AuthSession {
  return { accessToken: 'a', refreshToken: 'r-1', user: user(), expiresAt: EXPIRES };
}

/** Ошибка в ApiError-форме (code/status/details — конверт toApiError). */
function apiError(code: string, message: string, status?: number, details?: unknown): Error {
  return Object.assign(new Error(message), { code, status, details });
}

beforeEach(() => {
  setActivePinia(createPinia());
  authApiMock.updateProfile.mockReset();
  authApiMock.me.mockReset();
  authApiMock.uploadAvatar.mockReset();
  authApiMock.changePassword.mockReset();
  authApiMock.setPassword.mockReset();
  writeSessionCookieSpy.mockReset();
});

describe('auth-store: экшены профиля (B4)', () => {
  it('updateProfile: успех — user мерджится в сессию, токены и expiresAt НЕ меняются', async () => {
    const store = useAuthStore();
    store.session = session();
    const updated = user({ name: 'Иван П.', email: 'new@example.com', phone: '+79001234568' });
    authApiMock.updateProfile.mockResolvedValue(updated);

    const result = await store.updateProfile({ name: 'Иван П.' });

    expect(result).toEqual(updated);
    expect(store.user).toEqual(updated);
    // Токены/expiresAt не перевыпускаются (backend не выдаёт новые при правке).
    expect(store.session?.accessToken).toBe('a');
    expect(store.session?.refreshToken).toBe('r-1');
    expect(store.session?.expiresAt).toBe(EXPIRES);
    // persist(): cookie переписывается с той же сессией и обновлённым user.
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
    expect(writeSessionCookieSpy.mock.calls[0]?.[0]).toEqual(store.session);
  });

  it('updateProfile: CONFLICT — состояние не мутирует, ошибка пробрасывается', async () => {
    const store = useAuthStore();
    store.session = session();
    const before = store.session;
    authApiMock.updateProfile.mockRejectedValue(
      apiError('CONFLICT', 'Email уже используется', 409, { field: 'email' }),
    );

    await expect(store.updateProfile({ email: 'taken@example.com' })).rejects.toMatchObject({
      code: 'CONFLICT',
      status: 409,
      details: { field: 'email' },
    });
    expect(store.session).toBe(before);
    expect(store.user?.email).toBe('ivan@example.com');
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('updateProfile: 401-гейт пароля — ошибка пробрасывается, сессия цела', async () => {
    const store = useAuthStore();
    store.session = session();
    authApiMock.updateProfile.mockRejectedValue(
      apiError('UNAUTHORIZED', 'Для смены email/phone требуется текущий пароль', 401),
    );

    await expect(store.updateProfile({ email: 'new@example.com' })).rejects.toMatchObject({
      code: 'UNAUTHORIZED',
      status: 401,
    });
    expect(store.session?.user).toEqual(user());
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('refreshUser: обновляет user в сессии, токены не трогает', async () => {
    const store = useAuthStore();
    store.session = session();
    const fresh = user({ name: 'Свежий', phone: null });
    authApiMock.me.mockResolvedValue(fresh);

    const result = await store.refreshUser();

    expect(result).toEqual(fresh);
    expect(store.user).toEqual(fresh);
    expect(store.session?.accessToken).toBe('a');
    expect(store.session?.refreshToken).toBe('r-1');
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
  });

  it('refreshUser: 401 — не разлогинивает молча, ошибка пробрасывается', async () => {
    const store = useAuthStore();
    store.session = session();
    authApiMock.me.mockRejectedValue(apiError('UNAUTHORIZED', 'expired', 401));

    await expect(store.refreshUser()).rejects.toMatchObject({ status: 401 });
    expect(store.isAuthenticated).toBe(true);
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('refreshUser: без сессии — no-op (me не вызывается)', async () => {
    const store = useAuthStore();
    const result = await store.refreshUser();

    expect(result).toBeNull();
    expect(authApiMock.me).not.toHaveBeenCalled();
    expect(store.session).toBeNull();
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('uploadAvatar: успех — user с avatarUrl мерджится, токены не меняются (O1)', async () => {
    const store = useAuthStore();
    store.session = session();
    const updated = user({ avatarUrl: 'data:image/png;base64,AAA' });
    authApiMock.uploadAvatar.mockResolvedValue(updated);
    const file = new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' });

    const result = await store.uploadAvatar(file);

    expect(result.avatarUrl).toBe('data:image/png;base64,AAA');
    expect(store.user?.avatarUrl).toBe('data:image/png;base64,AAA');
    expect(store.session?.accessToken).toBe('a');
    expect(store.session?.refreshToken).toBe('r-1');
    expect(writeSessionCookieSpy).toHaveBeenCalledOnce();
    expect(authApiMock.uploadAvatar).toHaveBeenCalledWith(file);
  });

  it('uploadAvatar: FILE_TOO_LARGE — состояние не мутирует, ошибка пробрасывается (O1)', async () => {
    const store = useAuthStore();
    store.session = session();
    const before = store.session;
    authApiMock.uploadAvatar.mockRejectedValue(apiError('FILE_TOO_LARGE', 'Файл больше 5 МБ', 413));
    const file = new File([new Uint8Array(16)], 'big.png', { type: 'image/png' });

    await expect(store.uploadAvatar(file)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE', status: 413 });
    expect(store.session).toBe(before);
    expect(store.user?.avatarUrl).toBeNull();
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('changePassword: успех — user в сессии + refreshUser после мутации (O2)', async () => {
    const store = useAuthStore();
    store.session = session();
    const updated = user({ hasPassword: true });
    authApiMock.changePassword.mockResolvedValue({ user: updated, accessToken: 'fresh-access' });
    authApiMock.me.mockResolvedValue(updated);

    const result = await store.changePassword('Old12345', 'NewSecret123!');

    expect(authApiMock.changePassword).toHaveBeenCalledWith('Old12345', 'NewSecret123!');
    expect(authApiMock.me).toHaveBeenCalledOnce(); // refreshUser после успеха
    expect(result).toEqual(updated);
    expect(store.user).toEqual(updated);
    expect(store.session?.accessToken).toBe('fresh-access'); // F3: свежий токен сохранён
    expect(store.session?.refreshToken).toBe('r-1');
    expect(writeSessionCookieSpy).toHaveBeenCalledTimes(2); // persist + refreshUser
  });

  it('changePassword: 401 — состояние не мутирует, refreshUser не вызывается (O2)', async () => {
    const store = useAuthStore();
    store.session = session();
    const before = store.session;
    authApiMock.changePassword.mockRejectedValue(apiError('UNAUTHORIZED', 'Неверный текущий пароль', 401));

    await expect(store.changePassword('wrong', 'NewSecret123!')).rejects.toMatchObject({ status: 401 });
    expect(store.session).toBe(before);
    expect(authApiMock.me).not.toHaveBeenCalled();
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });

  it('setPassword: гость → hasPassword=true в сессии, refreshUser после мутации (O2)', async () => {
    const store = useAuthStore();
    store.session = session();
    store.session.user = user({ hasPassword: false, email: '' });
    const updated = user({ hasPassword: true });
    authApiMock.setPassword.mockResolvedValue({ user: updated, accessToken: 'fresh-access' });
    authApiMock.me.mockResolvedValue(updated);

    const result = await store.setPassword('NewSecret123!');

    expect(authApiMock.setPassword).toHaveBeenCalledWith('NewSecret123!');
    expect(authApiMock.me).toHaveBeenCalledOnce();
    expect(result.hasPassword).toBe(true);
    expect(store.user?.hasPassword).toBe(true);
    expect(store.session?.accessToken).toBe('fresh-access'); // F3
    expect(store.session?.refreshToken).toBe('r-1');
    expect(writeSessionCookieSpy).toHaveBeenCalledTimes(2);
  });

  it('setPassword: 422 — ошибка пробрасывается, сессия цела (O2)', async () => {
    const store = useAuthStore();
    store.session = session();
    authApiMock.setPassword.mockRejectedValue(apiError('VALIDATION_ERROR', 'Уже есть пароль', 422));

    await expect(store.setPassword('NewSecret123!')).rejects.toMatchObject({ status: 422 });
    expect(store.user?.hasPassword).toBe(true);
    expect(authApiMock.me).not.toHaveBeenCalled();
    expect(writeSessionCookieSpy).not.toHaveBeenCalled();
  });
});
