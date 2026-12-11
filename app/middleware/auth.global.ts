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
  if (!isAdminArea && !isPlatformArea) {
    return;
  }

  // Login-страницы зон открыты всем.
  if (to.path === '/admin/login' || to.path === '/admin/register' || to.path === '/platform/login') {
    return;
  }

  const auth = useAuthStore();
  auth.hydrate();

  if (!auth.isAuthenticated) {
    const area = isPlatformArea ? 'platform' : 'admin';
    return navigateTo({
      path: loginPathForArea(area),
      query: { redirect: to.fullPath },
    });
  }
});