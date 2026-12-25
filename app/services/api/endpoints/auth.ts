/** Auth API: mock или real в зависимости от NUXT_PUBLIC_ENABLE_MOCKS. */

import { apiFetch } from '../http';
import { buildSession, mapAuthUser, slugifyName } from '../mappers';
import type { BackendAuthUser, BackendTokenPayload } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { authRepository } from '../../mock/repositories/authRepository';
import type {
  AuthSession,
  AuthUser,
  CustomerRegisterRequest,
  LoginRequest,
  OtpRequestResult,
  PasswordResetRequestResult,
  ProfileUpdateRequest,
  RegisterRequest,
  TelegramLinkResult,
  TelegramStatus,
} from '../../../types/domains/auth';

export const authApi = {
  async login(input: LoginRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.login(input);
    // Backend принимает email ИЛИ телефон (ровно одно из полей) + опциональный expectedRole.
    const body: Record<string, unknown> = input.email
      ? { email: input.email, password: input.password }
      : { phone: input.phone, password: input.password };
    if (input.expectedRole) body.expectedRole = input.expectedRole;
    const payload = await apiFetch<BackendTokenPayload>('/auth/login', { method: 'POST', body });
    return buildSession(payload);
  },

  async register(input: RegisterRequest): Promise<AuthSession> {
    if (isMockMode()) return authRepository.register(input);
    // Backend ждёт вложенный tenant:{slug,name}; slug — заданный или транслит имени.
    const slug = input.tenantSlug || slugifyName(input.name);
    const payload = await apiFetch<BackendTokenPayload>('/auth/register', {
      method: 'POST',
      body: {
        email: input.email,
        password: input.password,
        name: input.name,
        tenant: { slug, name: input.name },
      },
    });
    // tenantSlug приписываем к пользователю сессии — редирект на /admin?tenant=slug.
    return buildSession(payload, slug);
  },

  /**
   * Регистрация клиента витрины паролем (backend /auth/customer-register):
   * создаёт пользователя CUSTOMER и карточку клиента в тенанте, выдаёт токены.
   */
  async registerCustomer(input: CustomerRegisterRequest, tenantSlug: string): Promise<AuthSession> {
    if (isMockMode()) return authRepository.registerCustomer(input, tenantSlug);
    const payload = await apiFetch<BackendTokenPayload>('/auth/customer-register', {
      method: 'POST',
      query: { tenant: tenantSlug },
      body: { name: input.name, email: input.email, phone: input.phone, password: input.password },
    });
    return buildSession(payload);
  },

  /**
   * Запрос ссылки сброса пароля (email или телефон) — письмо на почту аккаунта.
   * В mock-режиме токен возвращается в ответе (реальной почты нет).
   */
  async requestPasswordReset(identifier: string): Promise<PasswordResetRequestResult> {
    if (isMockMode()) return authRepository.requestPasswordReset(identifier);
    return apiFetch<PasswordResetRequestResult>('/auth/password-request', {
      method: 'POST',
      body: { identifier },
    });
  },

  /** Сброс пароля по токену из письма. Гасит все сессии пользователя. */
  async resetPassword(token: string, password: string): Promise<{ message: string }> {
    if (isMockMode()) return authRepository.resetPassword(token, password);
    return apiFetch<{ message: string }>('/auth/password-reset', {
      method: 'POST',
      body: { token, password },
    });
  },

  /**
   * S3: backend гасит refresh-семью по httpOnly-cookie `refresh_token` —
   * JS-токен не нужен, тело запроса пустое (credentials: 'include' в apiFetch).
   * Logout идемпотентен: backend гасит cookie всегда, без токена — no-op.
   */
  async logout(): Promise<void> {
    if (isMockMode()) return authRepository.logout();
    await apiFetch('/auth/logout', { method: 'POST' });
  },

  async me(): Promise<AuthUser> {
    if (isMockMode()) return authRepository.me();
    const payload = await apiFetch<{ user: BackendAuthUser; plan: string | null }>('/auth/me');
    return mapAuthUser(payload.user);
  },

  /**
   * Редактирование собственного профиля (backend PATCH /auth/me, B1/B2):
   * белый список name/email/phone + currentPassword-гейт при смене email/phone.
   * Ответ — { user } (envelope {data:{user}} разворачивает apiFetch) → AuthUser.
   * Ошибки: 422 (пустое тело), 401 (гейт пароля), 409 CONFLICT с details.field
   * ('email' | 'phone' — занятый email/phone глобально).
   */
  async updateProfile(input: ProfileUpdateRequest): Promise<AuthUser> {
    if (isMockMode()) return authRepository.updateProfile(input);
    const payload = await apiFetch<{ user: BackendAuthUser }>('/auth/me', {
      method: 'PATCH',
      // Спрейд в литерал: interface не совместим с Record<string, unknown>
      // (нет implicit index signature) — так же, как тела остальных эндпоинтов.
      body: { ...input },
    });
    return mapAuthUser(payload.user);
  },

  /**
   * Загрузка аватара (backend POST /auth/avatar, O1): multipart `file`
   * (jpeg/png/webp ≤5 МБ — whitelist MIME + magic bytes на backend) →
   * 201 { user } с avatarUrl. Ошибки: 415 FILE_TYPE_INVALID, 413
   * FILE_TOO_LARGE, 422 VALIDATION_ERROR (файл не передан).
   */
  async uploadAvatar(file: File): Promise<AuthUser> {
    if (isMockMode()) return authRepository.uploadAvatar(file);
    const form = new FormData();
    form.append('file', file);
    const payload = await apiFetch<{ user: BackendAuthUser }>('/auth/avatar', {
      method: 'POST',
      body: form,
    });
    return mapAuthUser(payload.user);
  },

  /**
   * O2: смена пароля парольного аккаунта (backend POST /auth/password-change):
   * `{currentPassword,newPassword}` (min 8) → 201 {user, accessToken}. Свежий
   * accessToken переподписан с новым хешем (актуальный emailVerified без
   * ожидания refresh-ротации, F3) — store обязан сохранить его в сессию.
   * Ошибки: 401 — неверный текущий пароль, 422 — гость/короткий пароль.
   */
  async changePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<{ user: AuthUser; accessToken?: string }> {
    if (isMockMode()) return { user: await authRepository.changePassword(currentPassword, newPassword) };
    const payload = await apiFetch<{ user: BackendAuthUser; accessToken?: string }>('/auth/password-change', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
    return { user: mapAuthUser(payload.user), accessToken: payload.accessToken };
  },

  /**
   * O2: установка пароля passwordless-гостем (backend POST /auth/password-set):
   * `{newPassword}` (min 8) → 201 {user, accessToken} с hasPassword=true.
   * 422 — аккаунт уже с паролем или короткий пароль.
   */
  async setPassword(newPassword: string): Promise<{ user: AuthUser; accessToken?: string }> {
    if (isMockMode()) return { user: await authRepository.setPassword(newPassword) };
    const payload = await apiFetch<{ user: BackendAuthUser; accessToken?: string }>('/auth/password-set', {
      method: 'POST',
      body: { newPassword },
    });
    return { user: mapAuthUser(payload.user), accessToken: payload.accessToken };
  },

  /**
   * R1.2b: запрос OTP-кода входа (backend POST /auth/otp-request):
   * канал telegram привязанному аккаунту, иначе email. Код в ответе — только mock/dev.
   */
  async otpRequest(identifier: string, tenantSlug?: string, email?: string | null): Promise<OtpRequestResult> {
    if (isMockMode()) return authRepository.otpRequest(identifier, email ?? null);
    return apiFetch<OtpRequestResult>('/auth/otp-request', {
      method: 'POST',
      body: { identifier, tenant: tenantSlug, email: email ?? undefined },
    });
  },

  /** R1.2b: проверка OTP-кода → сессия CUSTOMER (backend POST /auth/otp-verify). */
  async otpVerify(
    identifier: string,
    code: string,
    tenantSlug?: string,
    opts?: { name?: string; email?: string | null },
  ): Promise<AuthSession> {
    if (isMockMode()) return authRepository.otpVerify(identifier, code, tenantSlug, opts?.name, opts?.email ?? null);
    const payload = await apiFetch<BackendTokenPayload>('/auth/otp-verify', {
      method: 'POST',
      body: { identifier, code, tenant: tenantSlug, name: opts?.name, email: opts?.email ?? undefined },
    });
    return buildSession(payload);
  },

  /** R1.2a: ссылка привязки Telegram своего аккаунта (POST /notifications/telegram/link). */
  async telegramLink(): Promise<TelegramLinkResult> {
    if (isMockMode()) return authRepository.telegramLink();
    return apiFetch<TelegramLinkResult>('/notifications/telegram/link', { method: 'POST' });
  },

  /** R1.2a: статус привязки Telegram своего аккаунта. */
  async telegramStatus(): Promise<TelegramStatus> {
    if (isMockMode()) return authRepository.telegramStatus();
    return apiFetch<TelegramStatus>('/notifications/telegram/status');
  },

  /** R1.2a: отвязка Telegram своего аккаунта. */
  async telegramUnlink(): Promise<void> {
    if (isMockMode()) return authRepository.telegramUnlink();
    await apiFetch('/notifications/telegram/link', { method: 'DELETE' });
  },

  /** R1.2c mock-only: симуляция /start бота (в real-режиме недоступна). */
  async telegramSimulateStart(token: string): Promise<TelegramStatus> {
    if (isMockMode()) return authRepository.telegramConsumeMock(token);
    throw new Error('Симуляция /start доступна только в mock-режиме');
  },
};