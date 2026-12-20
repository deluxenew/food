import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useAuthStore } from '../../../app/stores/auth';
import type { AuthSession, AuthUser, UserRole } from '../../../app/types/domains/auth';

/**
 * Роль-гейты auth-store: isCustomer отличает клиентов витрины от tenant-персонала.
 * Избранное/адреса (backend /client/*) существуют только у CUSTOMER — фронтенд
 * не должен дёргать эти эндпоинты под tenant-ролями (403 FORBIDDEN).
 */

vi.mock('../../../app/services/api/endpoints/auth', () => ({ authApi: {} }));
vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: vi.fn(() => null),
  writeSessionCookie: vi.fn(),
}));

function user(role: UserRole): AuthUser {
  return {
    id: 'usr-1',
    name: 'Тест',
    email: 'test@example.com',
    phone: '+79001234567',
    role,
    tenantSlug: 'demo-shaurma',
    hasPassword: true,
    avatarUrl: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function sessionWith(role: UserRole): AuthSession {
  return { accessToken: 'a', refreshToken: 'r', user: user(role), expiresAt: '2027-01-01T00:00:00.000Z' };
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('auth-store: роль-гейты', () => {
  it('client: isCustomer=true, tenant-гейты=false', () => {
    const store = useAuthStore();
    store.session = sessionWith('client');

    expect(store.isAuthenticated).toBe(true);
    expect(store.isCustomer).toBe(true);
    expect(store.isTenantStaff).toBe(false);
    expect(store.isPlatformAdmin).toBe(false);
    expect(store.isCourier).toBe(false);
  });

  it('tenant_owner/tenant_manager: isCustomer=false (избранное не запрашиваем)', () => {
    const store = useAuthStore();
    store.session = sessionWith('tenant_owner');
    expect(store.isCustomer).toBe(false);
    expect(store.isTenantStaff).toBe(true);

    store.session = sessionWith('tenant_manager');
    expect(store.isCustomer).toBe(false);
    expect(store.isTenantStaff).toBe(true);
  });

  it('platform_admin/courier: isCustomer=false', () => {
    const store = useAuthStore();
    store.session = sessionWith('platform_admin');
    expect(store.isCustomer).toBe(false);
    expect(store.isPlatformAdmin).toBe(true);

    store.session = sessionWith('courier');
    expect(store.isCustomer).toBe(false);
    expect(store.isCourier).toBe(true);
  });

  it('без сессии: все гейты=false', () => {
    const store = useAuthStore();
    store.session = null;

    expect(store.isAuthenticated).toBe(false);
    expect(store.isCustomer).toBe(false);
    expect(store.isTenantStaff).toBe(false);
    expect(store.isPlatformAdmin).toBe(false);
    expect(store.isCourier).toBe(false);
  });
});