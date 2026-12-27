/** Mock auth: логин/регистрация с детерминированными ролями по email/телефону. */

import type {
  AuthSession,
  AuthUser,
  CustomerRegisterRequest,
  ExpectedLoginRole,
  LoginRequest,
  OtpRequestResult,
  PasswordResetRequestResult,
  ProfileUpdateRequest,
  RegisterRequest,
  TelegramLinkResult,
  TelegramStatus,
} from '../../../types/domains/auth';
import { readSessionCookie, writeSessionCookie } from '../../api/cookies';
import { EXPECTED_ROLE_TO_USER_ROLE } from '../../api/mappers';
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
/**
 * Аватары (O1): data URL на пользователя в sessionStorage. Дублирует
 * avatarUrl сессии, потому что cookie имеет лимит размера — крупный
 * data URL в cookie не влезет; me() накладывает аватар из этого реестра.
 */
const AVATARS_KEY = 'mock-avatars';
/** R1.2b mock: OTP-коды входа (sessionStorage; код в открытом виде — только mock). */
const OTP_CODES_KEY = 'mock-otp-codes';
/** R1.2a/c mock: одноразовые токены привязки Telegram. */
const TELEGRAM_LINKS_KEY = 'mock-telegram-links';

/** TTL access-токена мока (совпадает с backend и cookies.ts: 15 минут). */
const MOCK_ACCESS_TTL_MS = 15 * 60_000;

/** Whitelist MIME аватара — паритет backend POST /auth/avatar (O1). */
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
/** Лимит размера аватара — 5 МБ (backend FILE_TOO_LARGE → 413). */
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

interface MockClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  password: string;
  tenantSlug: string;
  /** R1.2a/c mock: привязанный Telegram chatId (null/undefined — не привязан). */
  telegramChatId?: string | null;
}

interface MockOtpCode {
  identifier: string;
  code: string;
  expiresAt: number;
  attempts: number;
  consumedAt: number | null;
  createdAt: number;
}

interface MockTelegramLink {
  token: string;
  userId: string;
  expiresAt: number;
  consumedAt: number | null;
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

interface MockAvatar {
  userId: string;
  dataUrl: string;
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
  user.telegramChatId = client.telegramChatId ?? null;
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

/**
 * Паритет ролевого гейта backend POST /auth/login: после проверки пароля
 * `user.role === expectedRole`; при несовпадении — 403 FORBIDDEN с читаемым
 * сообщением (сессия не выдаётся). enum backend мапится в доменную роль
 * общим маппером (mappers.ts).
 */
function assertExpectedRole(user: AuthUser, expectedRole?: ExpectedLoginRole): void {
  if (!expectedRole) return;
  const required = EXPECTED_ROLE_TO_USER_ROLE[expectedRole];
  if (required && user.role !== required) {
    throw mockApiError('FORBIDDEN', 'Учётная запись не подходит для этого экрана входа', 403);
  }
}

/** Регистрирует refresh-токен в реестре (sessionStorage) и возвращает его. */
function registerRefreshToken(user: AuthUser): string {
  const token = `mock-refresh-${user.id}-${Date.now().toString(36)}`;
  const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY);
  tokens.push({ token, user });
  writeJson(REFRESH_TOKENS_KEY, tokens);
  return token;
}

/**
 * File → data URL. В браузере — FileReader; в Node (unit-тесты) —
 * arrayBuffer + base64 (FileReader в Node нет).
 */
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
      reader.readAsDataURL(file);
      return;
    }
    void file
      .arrayBuffer()
      .then((buffer) => resolve(`data:${file.type};base64,${Buffer.from(buffer).toString('base64')}`))
      .catch(() => reject(new Error('Не удалось прочитать файл')));
  });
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
 * O2: после смены/установки пароля сессия обновляется, а чужие «семьи»
 * гасятся — в реестре refresh-токенов остаётся только текущий токен
 * (и токены других пользователей). Текущая сессия продолжает работать.
 */
function persistPasswordSession(session: AuthSession, user: AuthUser): void {
  writeSessionCookie({ ...session, user });
  const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY)
    .filter((t) => t.user.id !== user.id || t.token === session.refreshToken)
    .map((t) => (t.user.id === user.id ? { ...t, user } : t));
  writeJson(REFRESH_TOKENS_KEY, tokens);
  // F2-паритет: ручная смена пароля гасит прежние reset-токены пользователя.
  if (user.email) {
    writeJson(
      RESET_TOKENS_KEY,
      readJson<MockResetToken>(RESET_TOKENS_KEY).filter((t) => t.identifier !== user.email),
    );
  }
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
    // S16: минимум как в UI (LoginForm/CustomerRegisterForm — 8 символов).
    // Backend-login мягче (min 1: легаси-аккаунты), но все пароли создаются
    // политикой min 8 — коротких не существует ни в mock, ни в real.
    if (input.password.length < 8) {
      throw new Error('Пароль минимум 8 символов');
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
        const user = clientToUser(client);
        assertExpectedRole(user, input.expectedRole);
        return sessionFor(user);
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
    // N7: manager@/staff@ → tenant_manager (read-only в настройках; STAFF прижат
    // к tenant_manager в фронтенде), admin@ → platform_admin.
    // R1.1b: courier@ → courier (кабинет курьера; как демо-курьер backend-сида).
    const role: AuthUser['role'] = email.startsWith('admin@')
      ? 'platform_admin'
      : email.startsWith('courier@')
        ? 'courier'
        : email.startsWith('manager@') || email.startsWith('staff@')
          ? 'tenant_manager'
          : 'tenant_owner';
    const user = buildUser(email, role);
    assertExpectedRole(user, input.expectedRole);
    return sessionFor(user);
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
    // Паритет backend: все reset-токены пользователя мертвы, все его
    // refresh-сессии отозваны (потребуется вход с новым паролем).
    writeJson(
      RESET_TOKENS_KEY,
      tokens.filter((t) => t.identifier !== client.email),
    );
    writeJson(
      REFRESH_TOKENS_KEY,
      readJson<MockRefreshToken>(REFRESH_TOKENS_KEY).filter((t) => t.user.id !== client.id),
    );
    return { message: 'Пароль обновлён. Войдите с новым паролем.' };
  },

  /**
   * N9-4: me() читает сессию из cookie (user живёт в sp_refresh и переживает
   * истечение sp_session). Нет сессии → ошибка 401, а не «вечный» demo-owner.
   * O1: аватар накладывается из реестра mock-avatars — cookie может не влезть
   * с крупным data URL (лимит размера), реестр это исправляет.
   */
  async me(): Promise<AuthUser> {
    await simulateLatency(50);
    const session = readSessionCookie();
    if (!session) {
      const error = new Error('UNAUTHORIZED');
      (error as Error & { status?: number }).status = 401;
      throw error;
    }
    const avatar = readJson<MockAvatar>(AVATARS_KEY).find((a) => a.userId === session.user.id);
    if (avatar && session.user.avatarUrl !== avatar.dataUrl) {
      return { ...session.user, avatarUrl: avatar.dataUrl };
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
   *    требует currentPassword (mock: непустой, без сверки — см. ниже);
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
    // Mock: непустой currentPassword принимается без сверки (гейт не проверяет
    // даже минимум — демо-удобство; mock-login при этом требует ≥8 символов, S16).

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
   * Аватар (паритет backend POST /auth/avatar, O1):
   *  - нет сессии → UNAUTHORIZED 401;
   *  - MIME-whitelist jpeg/png/webp → иначе FILE_TYPE_INVALID 415;
   *  - размер ≤5 МБ → иначе FILE_TOO_LARGE 413;
   *  - успех: data URL (как mock-фото меню), user сессии обновляется
   *    (cookie sp_refresh + реестр refresh-токенов), аватар дополнительно
   *    пишется в реестр mock-avatars (me() наложит его, если cookie не влезла).
   * Magic bytes backend не эмулируются — mock проверяет только MIME и размер.
   */
  async uploadAvatar(file: File): Promise<AuthUser> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) {
      throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    }
    if (!AVATAR_TYPES.includes(file.type)) {
      throw mockApiError('FILE_TYPE_INVALID', 'Допустимы только JPEG, PNG или WebP', 415);
    }
    if (file.size > AVATAR_MAX_BYTES) {
      throw mockApiError('FILE_TOO_LARGE', 'Файл больше 5 МБ', 413);
    }

    const dataUrl = await readFileAsDataUrl(file);
    const user: AuthUser = { ...session.user, avatarUrl: dataUrl };

    // Реестр аватаров: слот пользователя перезаписывается (как на backend).
    const avatars = readJson<MockAvatar>(AVATARS_KEY).filter((a) => a.userId !== user.id);
    avatars.push({ userId: user.id, dataUrl });
    writeJson(AVATARS_KEY, avatars);
    // Сессия: тот же refresh-токен, обновлённый user (cookie sp_refresh).
    writeSessionCookie({ ...session, user });
    // Реестр refresh-токенов: пользователь обновляется (refresh вернёт свежие данные).
    const tokens = readJson<MockRefreshToken>(REFRESH_TOKENS_KEY).map((t) =>
      t.user.id === user.id ? { ...t, user } : t,
    );
    writeJson(REFRESH_TOKENS_KEY, tokens);

    return user;
  },

  /**
   * O2: смена пароля (паритет POST /auth/password-change):
   *  - нет сессии → 401; гость (hasPassword=false) → 422;
   *  - текущий пароль: у зарегистрированного клиента сверяется с реестром
   *    mock-clients, у демо-персонала — любой непустой (без сверки);
   *  - новый пароль 8–200 символов (backend zod min 8) → иначе 422;
   *  - сессия/реестр токенов обновляются, чужие токены того же пользователя
   *    гасятся (аналог гашения чужих refresh-семей).
   */
  async changePassword(currentPassword: string, newPassword: string): Promise<AuthUser> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const user: AuthUser = { ...session.user };
    if (!user.hasPassword) {
      throw mockApiError('VALIDATION_ERROR', 'У аккаунта нет пароля — установите его через /auth/password-set', 422);
    }
    if (!currentPassword) throw mockApiError('UNAUTHORIZED', 'Неверный текущий пароль', 401);
    if (newPassword.length < 8 || newPassword.length > 200) {
      throw mockApiError('VALIDATION_ERROR', 'Пароль минимум 8 символов', 422);
    }

    const clients = readJson<MockClient>(CLIENTS_KEY);
    const clientIndex = clients.findIndex((c) => c.id === user.id);
    if (clientIndex >= 0 && clients[clientIndex]!.password !== currentPassword) {
      throw mockApiError('UNAUTHORIZED', 'Неверный текущий пароль', 401);
    }
    if (clientIndex >= 0) {
      clients[clientIndex] = { ...clients[clientIndex]!, password: newPassword };
      writeJson(CLIENTS_KEY, clients);
    }
    persistPasswordSession(session, user);
    return user;
  },

  /**
   * O2: установка пароля (паритет POST /auth/password-set) — только гость
   * (hasPassword=false); парольный аккаунт → 422. Апгрейд: hasPassword=true,
   * в реестре клиентов появляется запись с паролем (если её не было — гость),
   * чужие токены пользователя гасятся.
   */
  async setPassword(newPassword: string): Promise<AuthUser> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const user: AuthUser = { ...session.user };
    if (user.hasPassword) {
      throw mockApiError('VALIDATION_ERROR', 'У аккаунта уже есть пароль — используйте смену пароля', 422);
    }
    if (newPassword.length < 8 || newPassword.length > 200) {
      throw mockApiError('VALIDATION_ERROR', 'Пароль минимум 8 символов', 422);
    }

    const clients = readJson<MockClient>(CLIENTS_KEY);
    const clientIndex = clients.findIndex((c) => c.id === user.id);
    if (clientIndex >= 0) {
      clients[clientIndex] = { ...clients[clientIndex]!, password: newPassword };
    } else if (user.phone) {
      // Гостевой аккаунт не хранился в реестре — после апгрейда вход по паролю работает.
      clients.push({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        password: newPassword,
        tenantSlug: user.tenantSlug ?? 'demo-shaurma',
      });
    }
    writeJson(CLIENTS_KEY, clients);
    user.hasPassword = true;
    persistPasswordSession(session, user);
    return user;
  },

  /**
   * R1.2b mock: запрос OTP-кода — паритет backend:
   * telegram привязанному клиенту, иначе email (явный/аккаунта/identifier);
   * ≤3/мин на identifier → 429; код возвращается в ответе (mock).
   */
  async otpRequest(identifier: string, email?: string | null): Promise<OtpRequestResult> {
    await simulateLatency();
    const raw = identifier.trim();
    const isEmail = raw.includes('@');
    const key = isEmail ? raw.toLowerCase() : normalizeMockPhone(raw);
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const found = clients.find((c) => (isEmail ? c.email.toLowerCase() === key : c.phone === key));

    let channel: OtpRequestResult['channel'];
    if (found?.telegramChatId) {
      channel = 'telegram';
    } else {
      const emailTarget = email ?? found?.email ?? (isEmail ? key : null);
      if (!emailTarget || !emailTarget.includes('@')) {
        throw mockApiError('VALIDATION_ERROR', 'Не указан email для получения кода. Укажите email или привяжите Telegram.', 422);
      }
      channel = 'email';
    }

    const now = Date.now();
    const codes = readJson<MockOtpCode>(OTP_CODES_KEY);
    const recent = codes.filter((c) => c.identifier === key && now - c.createdAt < 60_000);
    if (recent.length >= 3) {
      throw mockApiError('RATE_LIMITED', 'Слишком частые запросы кода — попробуйте позже', 429);
    }
    for (const entry of codes) {
      if (entry.identifier === key && entry.consumedAt === null) entry.consumedAt = now;
    }
    const code = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
    const expiresAt = now + 5 * 60_000;
    codes.push({ identifier: key, code, expiresAt, attempts: 0, consumedAt: null, createdAt: now });
    writeJson(OTP_CODES_KEY, codes);
    return { channel, expiresAt: new Date(expiresAt).toISOString(), code };
  },

  /**
   * R1.2b mock: проверка кода → сессия CUSTOMER.
   * Неверный → 401 (5-я попытка → 429); истёк/использован/нет → 422;
   * парольный клиент → 401 после consume (как backend completeOtpCustomer).
   */
  async otpVerify(
    identifier: string,
    code: string,
    tenantSlug?: string,
    name?: string,
    email?: string | null,
  ): Promise<AuthSession> {
    await simulateLatency();
    const raw = identifier.trim();
    const isEmail = raw.includes('@');
    const key = isEmail ? raw.toLowerCase() : normalizeMockPhone(raw);
    const codes = readJson<MockOtpCode>(OTP_CODES_KEY);
    const latest = [...codes].filter((c) => c.identifier === key).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!latest || latest.consumedAt !== null || latest.expiresAt <= Date.now()) {
      throw mockApiError('VALIDATION_ERROR', 'Код не запрошен, истёк или уже использован', 422);
    }
    if (latest.attempts >= 5) {
      throw mockApiError('RATE_LIMITED', 'Исчерпаны попытки ввода кода. Запросите новый код.', 429);
    }
    if (latest.code !== code) {
      latest.attempts += 1;
      writeJson(OTP_CODES_KEY, codes);
      if (latest.attempts >= 5) {
        throw mockApiError('RATE_LIMITED', 'Исчерпаны попытки ввода кода. Запросите новый код.', 429);
      }
      throw mockApiError('UNAUTHORIZED', 'Неверный код', 401);
    }
    latest.consumedAt = Date.now();
    writeJson(OTP_CODES_KEY, codes);

    const clients = readJson<MockClient>(CLIENTS_KEY);
    const found = clients.find((c) => (isEmail ? c.email.toLowerCase() === key : c.phone === key));
    if (found && found.password.length > 0) {
      throw mockApiError('UNAUTHORIZED', 'Аккаунт с паролем — используйте вход с паролем', 401);
    }
    if (found) return sessionFor(clientToUser(found));

    const client: MockClient = {
      id: `usr-cli-${Date.now().toString(36)}`,
      name: name?.trim() || 'Гость',
      email: isEmail ? key : (email ?? ''),
      phone: isEmail ? '' : key,
      password: '',
      tenantSlug: tenantSlug ?? 'demo-shaurma',
    };
    clients.push(client);
    writeJson(CLIENTS_KEY, clients);
    return sessionFor(clientToUser(client));
  },

  /** R1.2a/c mock: выпуск ссылки привязки Telegram (TTL 15 мин, одноразовая). */
  async telegramLink(): Promise<TelegramLinkResult> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const token = `mock-tg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    const expiresAt = Date.now() + 15 * 60_000;
    const links = readJson<MockTelegramLink>(TELEGRAM_LINKS_KEY);
    links.push({ token, userId: session.user.id, expiresAt, consumedAt: null });
    writeJson(TELEGRAM_LINKS_KEY, links);
    return { url: `https://t.me/mock_bot?start=${token}`, linkToken: token, expiresAt: new Date(expiresAt).toISOString() };
  },

  /** R1.2a/c mock: статус привязки своего аккаунта (chatId наружу не отдаём). */
  async telegramStatus(): Promise<TelegramStatus> {
    await simulateLatency(50);
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const client = readJson<MockClient>(CLIENTS_KEY).find((c) => c.id === session.user.id);
    return { linked: Boolean(client?.telegramChatId ?? session.user.telegramChatId) };
  },

  /** R1.2a/c mock: отвязка Telegram своего аккаунта. */
  async telegramUnlink(): Promise<void> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const index = clients.findIndex((c) => c.id === session.user.id);
    if (index >= 0) {
      clients[index] = { ...clients[index]!, telegramChatId: null };
      writeJson(CLIENTS_KEY, clients);
    }
    writeSessionCookie({ ...session, user: { ...session.user, telegramChatId: null } });
  },

  /**
   * R1.2a/c mock: симуляция /start бота — consume одноразового токена
   * текущего пользователя и сохранение mock-chatId. Только для UI/e2e мока.
   */
  async telegramConsumeMock(token: string): Promise<TelegramStatus> {
    await simulateLatency();
    const session = readSessionCookie();
    if (!session) throw mockApiError('UNAUTHORIZED', 'Требуется авторизация', 401);
    const links = readJson<MockTelegramLink>(TELEGRAM_LINKS_KEY);
    const link = links.find((l) => l.token === token && l.userId === session.user.id);
    if (!link || link.consumedAt !== null || link.expiresAt <= Date.now()) {
      throw mockApiError('VALIDATION_ERROR', 'Ссылка привязки недействительна или истекла', 422);
    }
    link.consumedAt = Date.now();
    writeJson(TELEGRAM_LINKS_KEY, links);
    const chatId = `mock-chat-${session.user.id}`;
    const clients = readJson<MockClient>(CLIENTS_KEY);
    const index = clients.findIndex((c) => c.id === session.user.id);
    if (index >= 0) {
      clients[index] = { ...clients[index]!, telegramChatId: chatId };
      writeJson(CLIENTS_KEY, clients);
    }
    writeSessionCookie({ ...session, user: { ...session.user, telegramChatId: chatId } });
    return { linked: true };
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