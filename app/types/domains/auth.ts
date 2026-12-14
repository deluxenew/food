import type { ID, ISODateTime, TenantSlug } from '../common';

export type UserRole = 'client' | 'tenant_owner' | 'tenant_manager' | 'platform_admin';

export interface AuthUser {
  id: ID;
  name: string;
  email: string;
  role: UserRole;
  /** Тенант, к которому привязан пользователь (null — платформенный админ). */
  tenantSlug: TenantSlug | null;
  avatarUrl: string | null;
  createdAt: ISODateTime;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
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

/** Результат запроса ссылки сброса пароля. В mock-режиме token возвращается сразу (писем нет). */
export interface PasswordResetRequestResult {
  message: string;
  /** Только mock-режим: токен для e2e/демо без реальной почты. */
  token?: string;
}