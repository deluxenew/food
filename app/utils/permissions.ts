/** Матрица ролей и прав + проверки для RBAC. */

import type { UserRole } from '../types/domains/auth';

export type Permission = string;

/**
 * Права по ролям. Клиенту хватает публичных прав;
 * tenant-роли управляют меню/заказами/доставкой своего тенанта;
 * platform_admin — всё в платформенной зоне.
 */
export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  client: ['menu:read', 'orders:create', 'orders:read_own', 'cart:manage'],
  tenant_owner: [
    'menu:read',
    'menu:manage',
    'orders:read',
    'orders:manage',
    'queue:manage',
    'delivery:manage',
    'customers:read',
    'payments:read',
    'ads:manage',
    'analytics:read',
    'tenant:settings',
    'orders:create',
    'cart:manage',
  ],
  tenant_manager: [
    'menu:read',
    'menu:manage',
    'orders:read',
    'orders:manage',
    'queue:manage',
    'delivery:manage',
    'customers:read',
    'analytics:read',
    'orders:create',
    'cart:manage',
  ],
  platform_admin: [
    'platform:tenants',
    'platform:billing',
    'platform:ads',
    'platform:analytics',
    'platform:audit',
    'menu:read',
    'orders:read',
  ],
  // R1.1b: курьер видит только свои доставки и заработок (кабинет /courier).
  courier: ['delivery:read_own', 'delivery:accept', 'delivery:update_own', 'courier:earnings'],
};

export function hasPermission(role: UserRole | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAnyPermission(role: UserRole | null, permissions: readonly Permission[]): boolean {
  return permissions.some((permission) => hasPermission(role, permission));
}

/** Пользователь подходит странице, если его роль входит в список требуемых. */
export function roleAllowed(role: UserRole | null, required: readonly UserRole[]): boolean {
  if (!role) return false;
  if (required.length === 0) return true;
  return required.includes(role);
}

export const AREA_LOGIN_PATHS: Record<'admin' | 'platform' | 'courier', string> = {
  admin: '/admin/login',
  platform: '/platform/login',
  courier: '/courier/login',
};

export function loginPathForArea(area: 'admin' | 'platform' | 'courier'): string {
  return AREA_LOGIN_PATHS[area];
}