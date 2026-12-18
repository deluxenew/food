/**
 * RBAC middleware (именный: middleware: ['rbac'] на странице).
 * Читает definePageMeta({ rbac: [...] }), сверяет роль пользователя.
 * Нет авторизации → login зоны; нет прав → 403.
 */

import { useAuthStore } from '../stores/auth';
import { loginPathForArea, roleAllowed } from '../utils/permissions';
import type { UserRole } from '../types/domains/auth';

export default defineNuxtRouteMiddleware((to) => {
  const required = to.meta.rbac as UserRole[] | undefined;
  if (!required || required.length === 0) {
    return;
  }

  const auth = useAuthStore();
  auth.hydrate();

  if (!auth.isAuthenticated) {
    const area = to.path.startsWith('/platform') ? 'platform' : to.path.startsWith('/courier') ? 'courier' : 'admin';
    return navigateTo({
      path: loginPathForArea(area),
      query: { redirect: to.fullPath },
    });
  }

  // R1.1b: не-курьер в курьерской зоне → на логин курьера (не 403: у него
  // может быть сессия другой зоны, вход курьером её заменит).
  if (to.path.startsWith('/courier') && auth.role !== 'courier') {
    return navigateTo({ path: '/courier/login', query: { redirect: to.fullPath } });
  }

  if (!roleAllowed(auth.role, required)) {
    return createError({
      statusCode: 403,
      statusMessage: 'Недостаточно прав',
      message: 'У вашей роли нет доступа к этой странице',
    });
  }
});