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

  // Login-страницы зон и приглашение открыты всем (приглашённый ещё без сессии).
  if (to.path === '/admin/login' || to.path === '/admin/register' || to.path === '/platform/login' || to.path === '/courier/login' || to.path === '/admin/accept-invite') {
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