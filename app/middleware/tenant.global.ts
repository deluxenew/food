/**
 * Глобальный middleware мультитенантности.
 * Порядок резолва: subdomain → ?tenant= → тенант авторизованного пользователя → NUXT_PUBLIC_DEFAULT_TENANT_SLUG.
 * Без тенанта — редирект на /tenant-required (платформенная зона не требует тенанта).
 */

import { useAuthStore } from '../stores/auth';
import { useTenantStore } from '../stores/tenant';
import { resolveTenantSlug, type TenantArea } from '../utils/tenant';

function currentHostname(): string {
  if (import.meta.server) {
    const headers = useRequestHeaders(['host', 'x-forwarded-host']);
    const host = headers['host'] ?? headers['x-forwarded-host'] ?? 'localhost';
    return String(host).split(',')[0]?.trim() || 'localhost';
  }
  return window.location.hostname;
}

export default defineNuxtRouteMiddleware(async (to) => {
  // Платформенная зона и сама страница ошибки тенанта не требуют тенанта.
  if (to.path.startsWith('/platform') || to.path === '/tenant-required') {
    return;
  }

  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  const tenantStore = useTenantStore();

  // Сессия читается из cookie (SSR + client) — slug пользователя важен для резолва.
  authStore.hydrate();

  const rawQueryTenant = to.query['tenant'];
  const queryTenant = typeof rawQueryTenant === 'string' ? rawQueryTenant : undefined;
  const authenticatedSlug = authStore.user?.tenantSlug ?? null;
  const area: TenantArea = to.path.startsWith('/admin') ? 'admin' : 'client';

  // Админ-зона: query-тенант не совпадает с сессионным — не загружаем чужой
  // тенант, возвращаемся в свой /admin без query.
  if (area === 'admin' && queryTenant && authenticatedSlug && queryTenant !== authenticatedSlug) {
    return navigateTo('/admin', { replace: true });
  }

  const slug = resolveTenantSlug({
    hostname: currentHostname(),
    query: { tenant: queryTenant },
    defaultTenantSlug: config.public.defaultTenantSlug,
    authenticatedTenantSlug: authenticatedSlug,
    area,
  });

  if (!slug) {
    return navigateTo('/tenant-required');
  }

  if (tenantStore.slug !== slug || !tenantStore.current) {
    const tenant = await tenantStore.loadBySlug(slug);
    if (!tenant) {
      return navigateTo({ path: '/tenant-required', query: { requestedSlug: slug } });
    }
  }
});