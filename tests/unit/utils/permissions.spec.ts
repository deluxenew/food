import { describe, expect, it } from 'vitest';
import {
  ROLE_PERMISSIONS,
  hasAnyPermission,
  hasPermission,
  loginPathForArea,
  roleAllowed,
} from '../../../app/utils/permissions';

describe('permissions', () => {
  it('client может читать меню и создавать заказы', () => {
    expect(hasPermission('client', 'menu:read')).toBe(true);
    expect(hasPermission('client', 'orders:create')).toBe(true);
    expect(hasPermission('client', 'orders:manage')).toBe(false);
    expect(hasPermission('client', 'platform:tenants')).toBe(false);
  });

  it('tenant_manager управляет меню и очередью, но не настройками тенанта', () => {
    expect(hasPermission('tenant_manager', 'menu:manage')).toBe(true);
    expect(hasPermission('tenant_manager', 'queue:manage')).toBe(true);
    expect(hasPermission('tenant_manager', 'tenant:settings')).toBe(false);
  });

  it('tenant_owner может менять настройки тенанта', () => {
    expect(hasPermission('tenant_owner', 'tenant:settings')).toBe(true);
  });

  it('platform_admin управляет платформой', () => {
    expect(hasPermission('platform_admin', 'platform:tenants')).toBe(true);
    expect(hasPermission('platform_admin', 'platform:billing')).toBe(true);
    expect(hasPermission('platform_admin', 'menu:manage')).toBe(false);
  });

  it('null-роль не имеет прав', () => {
    expect(hasPermission(null, 'menu:read')).toBe(false);
    expect(hasAnyPermission(null, ['menu:read'])).toBe(false);
  });

  it('hasAnyPermission проверяет any из списка', () => {
    expect(hasAnyPermission('client', ['orders:manage', 'menu:read'])).toBe(true);
    expect(hasAnyPermission('client', ['orders:manage', 'queue:manage'])).toBe(false);
  });

  it('roleAllowed: пустой список = всем, null = никому', () => {
    expect(roleAllowed(null, ['client'])).toBe(false);
    expect(roleAllowed('client', [])).toBe(true);
    expect(roleAllowed('client', ['client', 'tenant_owner'])).toBe(true);
    expect(roleAllowed('client', ['tenant_owner'])).toBe(false);
  });

  it('каждая роль покрыта матрицей прав', () => {
    for (const role of Object.keys(ROLE_PERMISSIONS)) {
      expect(ROLE_PERMISSIONS[role as keyof typeof ROLE_PERMISSIONS].length).toBeGreaterThan(0);
    }
  });

  it('loginPathForArea отдаёт пути входа зон', () => {
    expect(loginPathForArea('admin')).toBe('/admin/login');
    expect(loginPathForArea('platform')).toBe('/platform/login');
  });
});