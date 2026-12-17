/** Mock auth: логин/регистрация с детерминированными ролями по email/телефону. */

import type {
  AuthSession,
  AuthUser,
  CustomerRegisterRequest,
  LoginRequest,
  PasswordResetRequestResult,
  ProfileUpdateRequest,
  RegisterRequest,
} from '../../../types/domains/auth';
import { readSessionCookie, writeSessionCookie } from '../../api/cookies';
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
    // У персонала mock-телефона нет (как у owner/manager в backend-сидах).
    phone: null,
    role,
    tenantSlug: role === 'platform_admin' ? null : (email.endsWith('@platform.local') ? null : 'demo-shaurma'),
    // Персонал входит паролем (mock принимает любой) — аккаунт С паролем.
    hasPassword: true,
    avatarUrl: null,
    createdAt: new Date().toISOString(),
  };
}

function clientToUser(client: MockClient): AuthUser {
  const user = buildUser(client.email, 'client', client.name);
  user.id = client.id;
  user.tenantSlug = client.tenantSlug;
  user.phone = client.phone;
  // Клиент зарегистрирован паролем; пустой пароль (гость) — passwordless.
  user.hasPassword = client.password.length > 0;
  return user;
}

/** Демо-аккаунты, которые в mock считаются «занятыми» email (как owner@/manager@ backend). */
const DEMO_EMAILS = ['owner@example.local', 'manager@example.local', 'admin@platform.local'];

/** Нормализация телефона как на backend (пробелы/скобки/дефисы убраны). */
function normalizeMockPhone(phone: string): string {
  return phone.replace(/[\s()-]/g, '');
}

/**
 * Ошибка в форме ApiError (code/message/status/details) — паритет с
 * toApiError реального API (занятый email/phone → CONFLICT + details.field).
 */
function mockApiError(code: string, message: string, status?: number, details?: unknown): Error {
  const error = new Error(message) as Error & { code: string; status?: number; details?: unknown };
  error.code = code;
  error.status = status;
  error.details = details;
  return error;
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
   * Редактирование собственного профиля (паритет backend PATCH /auth/me, B1/B2):
   *  - белый список name/email/phone; минимум одно поле (иначе VALIDATION_ERROR 422);
   *  - уникальность глобальная: демо-аккаунты (owner@/manager@example.local,
   *    admin@platform.local) и зарегистрированные клиенты — занятый email/phone
   *    → CONFLICT 409 с details.field = 'email' | 'phone';
   *  - ГЕЙТ ПАРОЛЯ: аккаунт С паролем (hasPassword=true) при смене email/phone
   *    требует currentPassword (mock-пароль — любой непустой, как в mock-login);
   *    гость (hasPassword=false) и смена только name — без пароля;
   *  - обновляются mock-пользователь СЕССИИ (cookie sp_refresh + реестр
   *    refresh-токенов) и запись зарегистрированного клиента (если есть).
   */
  async updateProfile(input: ProfileUpdateRequest): Promise<AuthUser> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) {
      throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    }
    const user: AuthUser = { ...session.user };

    const name = input.name !== undefined ? input.name.trim() : undefined;
    const email = input.email !== undefined ? input.email.trim().toLowerCase() : undefined;
    const phone = input.phone !== undefined ? normalizeMockPhone(input.phone) : undefined;

    if (name === undefined && email === undefined && phone === undefined) {
      throw mockApiError('VALIDATION_ERROR', 'Нечего обновлять', 422);
    }

    // «Меняется» = поле передано И значение отличается от текущего.
    const emailChanged = email !== undefined && email !== user.email;
    const phoneChanged = phone !== undefined && phone !== user.phone;

    // Гейт пароля: смена email/phone у аккаунта С паролем — currentPassword обязателен.
    if (user.hasPassword && (emailChanged || phoneChanged) && !input.currentPassword) {
      throw mockApiError('UNAUTHORIZED', 'Для смены email/phone требуется текущий пароль', 401);
    }
    // Mock: непустой currentPassword принимается без сверки (как mock-login персонала).

    // Уникальность email/phone: демо-аккаунты + зарегистрированные клиенты (кроме себя).
    const clients = readJson<MockClient>(CLIENTS_KEY);
    if (emailChanged) {
      // emailChanged ⇒ email ≠ user.email: демо-адрес занят другим аккаунтом.
      const demoTaken = DEMO_EMAILS.includes(email!);
      const clientTaken = clients.some((c) => c.id !== user.id && c.email.toLowerCase() === email);
      if (demoTaken || clientTaken) {
        throw mockApiError('CONFLICT', 'Email уже используется', 409, { field: 'email' });
      }
    }
    if (phoneChanged) {
      const clientTaken = clients.some((c) => c.id !== user.id && c.phone === phone);
      if (clientTaken) {
        throw mockApiError('CONFLICT', 'Телефон уже используется', 409, { field: 'phone' });
      }
    }

    if (name !== undefined) user.name = name;
    if (emailChanged) user.email = email!;
    if (phoneChanged) user.phone = phone!;

    // Сессия: тот же refresh-токен, обновлённый user (cookie sp_refresh).
    writeSessionCookie({ ...session, user });
    // Реестр refresh-токенов: пользователь обновляется (refresh вернёт свежие данные).
    const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY).map((t) =>
      t.user.id === user.id ? { ...t, user } : t,
    );
    writeJson(REFRESH_TOKENS_KEY, tokens);
    // Зарегистрированный клиент (если пользователь — клиент витрины).
    const clientIndex = clients.findIndex((c) => c.id === user.id);
    if (clientIndex >= 0) {
      clients[clientIndex] = { ...clients[clientIndex]!, name: user.name, email: user.email, phone: user.phone ?? clients[clientIndex]!.phone };
      writeJson(CLIENTS_KEY, clients);
    }

    return user;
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