/** Store текущего тенанта (мультитенантность). */

import { defineStore } from 'pinia';
import { tenantsApi } from '../services/api/endpoints/tenants';
import { TENANT_COOKIE } from '../services/api/http';
import type { Tenant } from '../types/domains/tenant';

interface TenantState {
  current: Tenant | null;
  slug: string | null;
  loading: boolean;
  error: string | null;
}

export const useTenantStore = defineStore('tenant', {
  state: (): TenantState => ({
    current: null,
    slug: null,
    loading: false,
    error: null,
  }),

  getters: {
    isActive: (state): boolean => state.current?.status === 'active',
    isLoaded: (state): boolean => state.current !== null,
  },

  actions: {
    /** Загружает тенант и фиксирует slug в cookie (для X-Tenant-Slug в real API). */
    async loadBySlug(slug: string): Promise<Tenant | null> {
      this.slug = slug;
      this.loading = true;
      this.error = null;
      try {
        useCookie<string | null>(TENANT_COOKIE, { default: () => null }).value = slug;
        const tenant = await tenantsApi.getBySlug(slug);
        this.current = tenant;
        return tenant;
      } catch (error) {
        this.current = null;
        this.error = error instanceof Error ? error.message : 'TENANT_LOAD_FAILED';
        return null;
      } finally {
        this.loading = false;
      }
    },

    clear(): void {
      this.current = null;
      this.slug = null;
      this.error = null;
      useCookie<string | null>(TENANT_COOKIE, { default: () => null }).value = null;
    },
  },
});