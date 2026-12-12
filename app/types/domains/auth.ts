import type { ID, ISODateTime } from '../common';

export type UserRole = 'client' | 'tenant_owner' | 'tenant_manager' | 'platform_admin';

export interface AuthUser {
  id: ID;
  name: string;
  email: string;
  role: UserRole;
  /** Тенант, к которому привязан пользователь (null — платформенный админ). */
  tenantSlug: ID | null;
  avatarUrl: string | null;
  createdAt: ISODateTime;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
  expiresAt: ISODateTime;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  tenantSlug?: ID;
}

/** Регистрация обычного пользователя витрины (backend customer-entry, без пароля). */
export interface CustomerRegisterRequest {
  name: string;
  /** Нормализованный телефон: +?[0-9]{10,15} (контракт backend). */
  phone: string;
  email?: string;
}