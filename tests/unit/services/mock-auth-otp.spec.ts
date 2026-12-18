import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRepository } from '../../../app/services/mock/repositories/authRepository';
import type { AuthSession, AuthUser } from '../../../app/types/domains/auth';

/**
 * R1.2c: mock-паритет OTP (R1.2b) и привязки Telegram (R1.2a):
 * request: telegram привязанному, иначе email (явный/аккаунта/identifier);
 * verify: неверный 401, 5-я попытка 429, истёк/использован 422, парольный 401;
 * telegram: link→consume→status→unlink, повторный consume → 422.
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

/** Изменяемая cookie-сессия: writeSessionCookie в моке обновляет её (как bracket в браузере). */
const cookieBox: { current: AuthSession | null } = { current: null };

function baseUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'usr-1',
    name: 'Иван',
    email: 'ivan@example.com',
    phone: '+79001234567',
    role: 'client',
    tenantSlug: 'demo-shaurma',
    hasPassword: false,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function withSession(user: AuthUser): AuthSession {
  return { accessToken: 'a', refreshToken: 'r-1', user, expiresAt: '' };
}

async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { code: string; status?: number };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

const EMAIL = 'newguest@example.com';
const PHONE = '+79009990001';

beforeEach(() => {
  store.clear();
  cookieBox.current = null;
  readSessionCookieSpy.mockReset();
  writeSessionCookieSpy.mockReset();
  readSessionCookieSpy.mockImplementation(() => cookieBox.current);
  writeSessionCookieSpy.mockImplementation((session: AuthSession | null) => {
    cookieBox.current = session;
  });
});

describe('authRepository.otpRequest/otpVerify (R1.2c mock)', () => {
  it('новый гость по телефону+email: код возвращается, verify → сессия CUSTOMER без пароля', async () => {
    const issued = await authRepository.otpRequest(PHONE, EMAIL);
    expect(issued.channel).toBe('email');
    expect(issued.code).toMatch(/^\d{6}$/);

    const session = await authRepository.otpVerify(PHONE, issued.code!, 'demo-shaurma', 'Новый Гость', EMAIL);
    expect(session.user.role).toBe('client');
    expect(session.user.hasPassword).toBe(false);
    expect(session.user.phone).toBe(PHONE);
    expect(session.user.name).toBe('Новый Гость');
  });

  it('неверный код → 401; повторное использование верного → 422', async () => {
    const issued = await authRepository.otpRequest(PHONE, EMAIL);
    const wrong = issued.code === '000000' ? '111111' : '000000';
    const err = await expectMockError(authRepository.otpVerify(PHONE, wrong));
    expect(err.status).toBe(401);

    await authRepository.otpVerify(PHONE, issued.code!);
    const reuse = await expectMockError(authRepository.otpVerify(PHONE, issued.code!));
    expect(reuse.status).toBe(422);
  });

  it('лимит попыток: 5 неверных → 429, далее даже верный → 429', async () => {
    const issued = await authRepository.otpRequest(PHONE, EMAIL);
    const wrong = issued.code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) {
      const err = await expectMockError(authRepository.otpVerify(PHONE, wrong));
      expect(err.status).toBe(401);
    }
    const fifth = await expectMockError(authRepository.otpVerify(PHONE, wrong));
    expect(fifth.status).toBe(429);
    const correct = await expectMockError(authRepository.otpVerify(PHONE, issued.code!));
    expect(correct.status).toBe(429);
  });

  it('парольный зарегистрированный клиент → verify 401', async () => {
    await authRepository.registerCustomer(
      { name: 'Парольный', email: 'pass@example.com', phone: '+79001110001', password: 'password123' },
      'demo-shaurma',
    );
    const issued = await authRepository.otpRequest('+79001110001');
    expect(issued.channel).toBe('email'); // email из аккаунта
    const err = await expectMockError(authRepository.otpVerify('+79001110001', issued.code!));
    expect(err.status).toBe(401);
  });

  it('телефон без email и без привязки → 422 на request', async () => {
    const err = await expectMockError(authRepository.otpRequest(PHONE));
    expect(err.status).toBe(422);
  });
});

describe('authRepository telegram link (R1.2c mock)', () => {
  it('link → consume(mock) → status true → unlink → false; повтор consume → 422', async () => {
    cookieBox.current = withSession(baseUser());
    expect((await authRepository.telegramStatus()).linked).toBe(false);

    const link = await authRepository.telegramLink();
    expect(link.url).toContain('t.me/mock_bot?start=');

    expect((await authRepository.telegramConsumeMock(link.linkToken)).linked).toBe(true);
    expect((await authRepository.telegramStatus()).linked).toBe(true);

    const reuse = await expectMockError(authRepository.telegramConsumeMock(link.linkToken));
    expect(reuse.status).toBe(422);

    await authRepository.telegramUnlink();
    expect((await authRepository.telegramStatus()).linked).toBe(false);
  });

  it('без сессии link/status → 401', async () => {
    cookieBox.current = null;
    expect((await expectMockError(authRepository.telegramLink())).status).toBe(401);
    expect((await expectMockError(authRepository.telegramStatus())).status).toBe(401);
  });
});
