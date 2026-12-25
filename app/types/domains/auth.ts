import type { ID, ISODateTime, TenantSlug } from '../common';

export type UserRole = 'client' | 'tenant_owner' | 'tenant_manager' | 'platform_admin' | 'courier';

/**
 * Ожидаемая роль экрана входа (backend POST /api/v1/auth/login: `expectedRole`).
 * Enum совпадает с `public.users.role`; при несовпадении backend отдаёт 403
 * и не выпускает токены.
 */
export type ExpectedLoginRole =
  | 'SUPER_ADMIN'
  | 'TENANT_OWNER'
  | 'MANAGER'
  | 'STAFF'
  | 'COURIER'
  | 'CUSTOMER';

export interface AuthUser {
  id: ID;
  name: string;
  email: string;
  /** Телефон (backend UserResponse.phone); null — не задан. */
  phone: string | null;
  role: UserRole;
  /** Тенант, к которому привязан пользователь (null — платформенный админ). */
  tenantSlug: TenantSlug | null;
  /** У аккаунта есть пароль (false — passwordless-гость): смена email/phone требует currentPassword. */
  hasPassword: boolean;
  /** Привязанный Telegram chatId (R1.2a; backend в UserResponse не отдаёт — только mock-сессия). */
  telegramChatId?: string | null;
  avatarUrl: string | null;
  createdAt: ISODateTime;
}

export interface AuthSession {
  accessToken: string;
  /**
   * S3: в real-режиме refresh-токен НЕ доступен JS — backend выдаёт его
   * httpOnly-cookie `refresh_token`, фронтенд токен не видит и не хранит.
   * В mock-режиме токен присутствует (мок-реестр ротации, demo-данные).
   */
  refreshToken?: string;
  user: AuthUser;
  expiresAt: ISODateTime;
}

/**
 * Вход по email ИЛИ телефону (ровно одно из полей) + пароль.
 * Персонал витрины/платформы всегда входит по email; клиент — по email или телефону.
 */
export interface LoginRequest {
  email?: string;
  phone?: string;
  password: string;
  /** Роль экрана входа; без неё — легаси-вход без ролевого гейта. */
  expectedRole?: ExpectedLoginRole;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  tenantSlug?: TenantSlug;
}

/** Регистрация клиента витрины: связка email + телефон + пароль (backend customer-register). */
export interface CustomerRegisterRequest {
  name: string;
  /** Нормализованный телефон: +?[0-9]{10,15} (контракт backend). */
  phone: string;
  email: string;
  password: string;
}

/**
 * Редактирование собственного профиля (backend PATCH /auth/me, задачи B1/B2).
 * Белый список: name/email/phone; минимум одно поле (иначе backend 422).
 * currentPassword — только гейт: у аккаунта С паролем смена email/phone без
 * верного пароля → 401; гость (hasPassword=false) меняет без пароля.
 * Занятый email/phone → CONFLICT с details.field ('email' | 'phone').
 */
export interface ProfileUpdateRequest {
  name?: string;
  email?: string;
  phone?: string;
  /** Гейт пароля (не сохраняется как поле профиля). */
  currentPassword?: string;
}

/** Результат запроса ссылки сброса пароля. В mock-режиме token возвращается сразу (писем нет). */
export interface PasswordResetRequestResult {
  message: string;
  /** Только mock-режим: токен для e2e/демо без реальной почты. */
  token?: string;
}

export type StaffRole = 'TENANT_OWNER' | 'MANAGER' | 'STAFF' | 'COURIER';

/** R1.4b: краткая карточка товара в избранном. */
export interface Favorite {
  productId: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  basePrice: number;
  createdAt: string;
}

/** R1.4b: адрес из адресной книги клиента (копейки не участвуют). */
export interface Address {
  id: string;
  label: string;
  text: string;
  lat?: number;
  lon?: number;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: StaffRole;
  isActive: boolean;
  createdAt: string;
}

/** Результат приглашения: код (однократно показывается создателю) и срок. */
export interface StaffInviteResult {
  code: string;
  role: Exclude<StaffRole, 'TENANT_OWNER'>;
  expiresAt: string;
}

/* ------------------------------- R1.2b/c: OTP + Telegram ------------------------------- */

export type OtpChannel = 'telegram' | 'email';

/** Запрос OTP-кода (backend POST /auth/otp-request). */
export interface OtpRequestRequest {
  identifier: string;
  email?: string;
}

export interface OtpRequestResult {
  channel: OtpChannel;
  expiresAt: string;
  /** Только mock/dev окружения — код для e2e без реальной доставки. */
  code?: string;
}

export interface OtpVerifyRequest {
  identifier: string;
  code: string;
  name?: string;
  email?: string;
}

/** Результат выпуска ссылки привязки Telegram (POST /notifications/telegram/link). */
export interface TelegramLinkResult {
  url: string | null;
  linkToken: string;
  expiresAt: string;
}

/** Статус привязки Telegram своего аккаунта (chatId наружу не отдаётся). */
export interface TelegramStatus {
  linked: boolean;
}