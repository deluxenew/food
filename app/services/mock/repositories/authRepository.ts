/** Mock auth: логон/регистрация с детерминированными ролями по email. */

import type { AuthSession, AuthUser, CustomerRegisterRequest, LoginRequest, RegisterRequest } from '../../../types/domains/auth';
import { simulateLatency } from '../mockMode';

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

/**
 * Mock-правило: любой email, начинающийся с "admin@", получает роль platform_admin;
 * иначе — tenant_owner привязанный к demo-shaurma. Пароль любой непустой.
 * Это удобно для e2e и демо.
 */
export const authRepository = {
  async login(input: LoginRequest): Promise<AuthSession> {
    await simulateLatency();
    const email = input.email.trim().toLowerCase();
    if (!email || !input.password) {
      throw new Error('EMAIL_REQUIRED');
    }
    const role: AuthUser['role'] = email.startsWith('admin@') ? 'platform_admin' : 'tenant_owner';
    const user = buildUser(email, role);
    return {
      accessToken: `mock-access-${user.id}`,
      refreshToken: `mock-refresh-${user.id}`,
      user,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
  },

  async register(input: RegisterRequest): Promise<AuthSession> {
    await simulateLatency();
    const user = buildUser(input.email.trim().toLowerCase(), 'tenant_owner', input.name);
    user.tenantSlug = input.tenantSlug ?? 'demo-shaurma';
    return {
      accessToken: `mock-access-${user.id}`,
      refreshToken: `mock-refresh-${user.id}`,
      user,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
  },

  /** Клиент витрины (CUSTOMER): телефон + имя, привязка к текущему тенанту. */
  async registerCustomer(input: CustomerRegisterRequest, tenantSlug?: string): Promise<AuthSession> {
    await simulateLatency();
    const digits = input.phone.replace(/\D/g, '');
    const email = input.email?.trim() || `${digits}@client.local`;
    const user = buildUser(email, 'client', input.name);
    user.tenantSlug = tenantSlug ?? 'demo-shaurma';
    return {
      accessToken: `mock-access-${user.id}`,
      refreshToken: `mock-refresh-${user.id}`,
      user,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
  },

  async me(): Promise<AuthUser> {
    await simulateLatency(50);
    return buildUser('demo@demo-shaurma.local', 'tenant_owner', 'Demo Owner');
  },

  async logout(): Promise<void> {
    await simulateLatency(50);
  },
};