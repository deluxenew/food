/**
 * Глобальный auth middleware.
 * Защищает зоны /admin и /platform (кроме их login-страниц).
 * Клиентскую витрину не блокирует.
 */

import { useAuthStore } from '../stores/auth';
import { loginPathForArea } from '../utils/permissions';

export default defineNuxtRouteMiddleware((to) => {
  const isAdminArea = to.path.startsWith('/admin');
  const isPlatformArea = to.path.startsWith('/platform');
  const isCourierArea = to.path.startsWith('/courier');
  if (!isAdminArea && !isPlatformArea && !isCourierArea) {
    return;
  }

  // Login-страницы зон (включая ролевые /admin/login/*) и приглашение открыты всем.
  const publicAuthPaths = new Set([
    '/admin/login',
    '/admin/login/owner',
    '/admin/login/manager',
    '/admin/login/staff',
    '/admin/register',
    '/platform/login',
    '/courier/login',
    '/admin/accept-invite',
  ]);
  if (publicAuthPaths.has(to.path)) {
    return;
  }

  const auth = useAuthStore();
  auth.hydrate();

  if (!auth.isAuthenticated) {
    const area = isPlatformArea ? 'platform' : isCourierArea ? 'courier' : 'admin';
    return navigateTo({
      path: loginPathForArea(area),
      query: { redirect: to.fullPath },
    });
  }
});