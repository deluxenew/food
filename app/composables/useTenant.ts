/**Tenant-контекст: резолв slug и загрузка тенанта в store. */

import { useAuthStore } from '../stores/auth';
import { useTenantStore } from '../stores/tenant';
import { resolveTenantSlug, type TenantArea } from '../utils/tenant';
import type { Tenant } from '../types/domains/tenant';

function currentHostname(): string {
  if (import.meta.server) {
    const headers = useRequestHeaders(['host', 'x-forwarded-host']);
    const host = (headers['host'] ?? headers['x-forwarded-host'] ?? 'localhost') as string;
    return host.split(',')[0]?.trim() ?? 'localhost';
  }
  return window.location.hostname;
}

export function useTenant() {
  const store = useTenantStore();
  const authStore = useAuthStore();
  const config = useRuntimeConfig();

  /**
   * Резолвит slug тем же порядком, что и tenant- middleware:
   * в админ-зоне сессионный тенант персонала важнее ?tenant=.
   */
  function resolveSlug(query?: Record<string, string | undefined>, area: TenantArea = 'client'): string | null {
    authStore.hydrate();
    return resolveTenantSlug({
      hostname: currentHostname(),
      query,
      defaultTenantSlug: config.public.defaultTenantSlug,
      authenticatedTenantSlug: authStore.user?.tenantSlug ?? null,
      area,
    });
  }

  /** Гарантирует, что tenant загружен; возвращает tenant или null. */
  async function ensureLoaded(query?: Record<string, string | undefined>, area: TenantArea = 'client'): Promise<Tenant | null> {
    const slug = resolveSlug(query, area);
    if (!slug) return null;
    if (store.slug !== slug || !store.current) {
      return store.loadBySlug(slug);
    }
    return store.current;
  }

  return {
    store,
    tenant: computed(() => store.current),
    slug: computed(() => store.slug),
    loading: computed(() => store.loading),
    resolveSlug,
    ensureLoaded,
  };
}