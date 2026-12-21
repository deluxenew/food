/** Платформенные тенанты: список, детали, смена статуса. */

import { usePlatformStore } from '../../../stores/domain/platform';
import type { CreateTenantRequest, CreateTenantResult } from '../../../types/domains/platform';
import type { Tenant, TenantStatus, TenantSummary } from '../../../types/domains/tenant';

export function useTenantsAdmin() {
  const store = usePlatformStore();

  async function load(): Promise<TenantSummary[]> {
    await store.loadTenants();
    return store.tenants;
  }

  async function loadTenant(id: string): Promise<Tenant | null> {
    return store.loadTenant(id);
  }

  async function setStatus(id: string, status: TenantStatus): Promise<void> {
    await store.setTenantStatus(id, status);
  }

  /** F-SA1: создание тенанта; null — ошибка (store.error). */
  async function create(request: CreateTenantRequest): Promise<CreateTenantResult | null> {
    return store.createTenant(request);
  }

  return {
    tenants: computed(() => store.tenants),
    currentTenant: computed(() => store.currentTenant),
    loading: computed(() => store.loading),
    error: computed(() => store.error),
    load,
    loadTenant,
    setStatus,
    create,
  };
}