/** Mock auth: логин/регистрация с детерминированными ролями по email/телефону. */

import type {
  AuthSession,
  AuthUser,
  CustomerRegisterRequest,
  LoginRequest,
  PasswordResetRequestResult,
  RegisterRequest,
} from '../../../types/domains/auth';
import { readSessionCookie } from '../../api/cookies';
import { simulateLatency } from '../mockMode';

/**
 * Клиенты витрины и токены сброса живут в sessionStorage: переживают
 * навигацию в табе (e2e: регистрация → logout → вход), но не утекают между
 * браузерами/контекстами. В реальном бэкенде эту роль играет БД.
 */
const CLIENTS_KEY = 'mock-clients';
const RESET_TOKENS_KEY = 'mock-reset-tokens';
/** Выданные refresh-токены (для mock-refresh): ротация при каждом refresh. */
const REFRESH_TOKENS_KEY = 'mock-refresh-tokens';

/** TTL access-токена мока (совпадает с backend и cookies.ts: 15 минут). */
const MOCK_ACCESS_TTL_MS = 15 * 60_000;

interface MockClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  tenantSlug: string;
}

interface MockResetToken {
  token: string;
  identifier: string;
  createdAt: number;
}

interface MockRefreshToken {
  token: string;
  user: AuthUser;
}

function readJson<T>(key: string): T[] {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeJson(key: string, value: unknown[]): void {
  // SSR-страховка: в Node sessionStorage нет; мок-режим живёт только в браузере.
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(key, JSON.stringify(value));
}

function buildUser(email: string, role: AuthUser['role'], name?: string): AuthUser {
  const prefix = email.split('@')[0] ?? 'user';
  return {
    id: `usr-${prefix}`,
    name: name ?? prefix,
    email,
    role,
    tenantSlug: role === 'platform_admin' ? null : (email.endsWith('@platform.local') ? null : 'demo-shaurma'),
    avatarUrl: null,
    createdAt: new Date().toISOString(),
  };
}

function clientToUser(client: MockClient): AuthUser {
  const user = buildUser(client.email, 'client', client.name);
  user.id = client.id;
  user.tenantSlug = client.tenantSlug;
  return user;
}

/** Регистрирует refresh-токен в реестре (sessionStorage) и возвращает его. */
function registerRefreshToken(user: AuthUser): string {
  const token = `mock-refresh-${user.id}-${Date.now().toString(36)}`;
  const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY);
  tokens.push({ token, user });
  writeJson(REFRESH_TOKENS_KEY, tokens);
  return token;
}

function sessionFor(user: AuthUser): AuthSession {
  return {
    accessToken: `mock-access-${user.id}`,
    refreshToken: registerRefreshToken(user),
    user,
    // TTL access-токена как у backend/cookies: 15 минут (было 1 час — расходилось).
    expiresAt: new Date(Date.now() + MOCK_ACCESS_TTL_MS).toISOString(),
  };
}

/**
 * Mock-правило персонала: email, начинающийся с "admin@", получает роль
 * platform_admin; "manager@" — tenant_manager (N7: read-only-rol для e2e
 * настроек); иначе — tenant_owner (привязан к demo-shaurma).
 * Клиенты ищутся среди зарегистрированных (sessionStorage), пароль сверяется.
 */
export const authRepository = {
  async login(input: LoginRequest): Promise<AuthSession> {
    await simulateLatency();
    if (!input.password) {
      throw new Error('PASSWORD_REQUIRED');
    }

    // Клиент витрины: вход по email или телефону.
    if (input.phone || input.email) {
      const identifier = (input.phone ?? input.email ?? '').trim().toLowerCase();
      const clients = readJson<MockClient>(CLIENTS_KEY);
      const client = clients.find(
        (c) => c.phone.toLowerCase() === identifier || c.email.toLowerCase() === identifier,
      );
      if (client) {
        if (client.password !== input.password) {
          throw new Error('Неверный пароль');
        }
        return sessionFor(clientToUser(client));
      }
      // Телефон не зарегистрирован — вход невозможен (в отличие от customer-entry).
      if (input.phone) {
        throw new Error('Аккаунт не найден — зарегистрируйтесь');
      }
    }

    const email = (input.email ?? '').trim().toLowerCase();
    if (!email) {
      throw new Error('EMAIL_REQUIRED');
    }
    // N7: manager@ → tenant_manager (read-only в настройках), admin@ → platform_admin.
    const role: AuthUser['role'] = email.startsWith('admin@')
      ? 'platform_admin'
      : email.startsWith('manager@')
        ? 'tenant_manager'
        : 'tenant_owner';
    return sessionFor(buildUser(email, role));
  },

  async register(input: RegisterRequest): Promise<AuthSession> {
    await simulateLatency();
    const user = buildUser(input.email.trim().toLowerCase(), 'tenant_owner', input.name);
    user.tenantSlug = input.tenantSlug ?? 'demo-shaurma';
    return sessionFor(user);
  },

  /** Регистрация клиента витрины паролем (аналог backend customer-register). */
  async registerCustomer(input: CustomerRegisterRequest, tenantSlug?: string): Promise<AuthSession> {
    await simulateLatency();
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim();
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const clash = clients.find((c) => c.phone === phone || c.email.toLowerCase() === email);
    if (clash) {
      throw new Error('Телефон или email уже зарегистрированы');
    }
    const client: MockClient = {
      id: `usr-cli-${Date.now().toString(36)}`,
      name: input.name.trim(),
      email,
      phone,
      password: input.password,
      tenantSlug: tenantSlug ?? 'demo-shaurma',
    };
    clients.push(client);
    writeJson(CLIENTS_KEY, clients);
    return sessionFor(clientToUser(client));
  },

  /**
   * Запрос ссылки сброса (mock): токен возвращается сразу — реальной почты нет.
   * Идентификатор — email или телефон зарегистрированного клиента.
   */
  async requestPasswordReset(identifier: string): Promise<PasswordResetRequestResult> {
    await simulateLatency();
    const raw = identifier.trim().toLowerCase();
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const client = clients.find((c) => c.phone.toLowerCase() === raw || c.email.toLowerCase() === raw);
    if (!client) {
      throw new Error('Аккаунт не найден. Проверьте email или телефон.');
    }
    const token = `mock-reset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 26)}`;
    const tokens = readJson<MockResetToken>(RESET_TOKENS_KEY).filter((t) => t.identifier !== client.email);
    tokens.push({ token, identifier: client.email, createdAt: Date.now() });
    writeJson(RESET_TOKENS_KEY, tokens);
    return { message: `Ссылка для сброса пароля отправлена на ${client.email}. (mock: токен ниже)`, token };
  },

  /** Сброс пароля по токену из mock-«письма». */
  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    await simulateLatency();
    const tokens = readJson<MockResetToken>(RESET_TOKENS_KEY);
    const found = tokens.find((t) => t.token === token);
    if (!found) {
      throw new Error('Ссылка сброса недействительна');
    }
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const client = clients.find((c) => c.email === found.identifier);
    if (!client) {
      throw new Error('Аккаунт не найден');
    }
    client.password = password;
    writeJson(CLIENTS_KEY, clients);
    writeJson(
      RESET_TOKENS_KEY,
      tokens.filter((t) => t.token !== token),
    );
    return { message: 'Пароль обновлён. Войдите с новым паролем.' };
  },

  /**
   * N9-4: me() читает сессию из cookie (user живёт в sp_refresh и переживает
   * истечение sp_session). Нет сессии → ошибка 401, а не «вечный» demo-owner.
   */
  async me(): Promise<AuthUser> {
    await simulateLatency(50);
    const session = readSessionCookie();
    if (!session) {
      const error = new Error('UNAUTHORIZED');
      (error as Error & { status?: number }).status = 401;
      throw error;
    }
    return session.user;
  },

  /**
   * Mock-refresh: выдаёт свежий access по известному refresh-токену.
   * Ротация: старый refresh-токен гасится, новый регистрируется (семантика backend).
   * Бросает REFRESH_TOKEN_INVALID для неизвестного/погашенного токена.
   */
  async refresh(refreshToken: string): Promise<AuthSession> {
    await simulateLatency(50);
    const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY);
    const found = tokens.find((t) => t.token === refreshToken);
    if (!found) {
      throw new Error('REFRESH_TOKEN_INVALID');
    }
    writeJson(
      REFRESH_TOKENS_KEY,
      tokens.filter((t) => t.token !== refreshToken),
    );
    const user = found.user;
    return {
      accessToken: `mock-access-${user.id}`,
      refreshToken: registerRefreshToken(user),
      user,
      expiresAt: new Date(Date.now() + MOCK_ACCESS_TTL_MS).toISOString(),
    };
  },

  async logout(): Promise<void> {
    await simulateLatency(50);
    // Mock: logout гасит реестр refresh-токенов (семантика backend revoke-family).
    writeJson(REFRESH_TOKENS_KEY, []);
  },
};