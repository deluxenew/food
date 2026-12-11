/** Проверки прав для текущего пользователя. */

import { useAuthStore } from '../stores/auth';
import { hasAnyPermission, hasPermission, roleAllowed, type Permission } from '../utils/permissions';
import type { UserRole } from '../types/domains/auth';

export function usePermissions() {
  const auth = useAuthStore();

  return {
    role: computed(() => auth.role),
    can: (permission: Permission): boolean => hasPermission(auth.role, permission),
    canAny: (permissions: readonly Permission[]): boolean => hasAnyPermission(auth.role, permissions),
    /** Подходит ли роль странице с require'ми из definePageMeta({ rbac }). */
    allowedFor: (required: readonly UserRole[]): boolean => roleAllowed(auth.role, required),
  };
}