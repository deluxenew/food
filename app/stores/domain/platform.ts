/** Доменный store платформенной зоны. */

import { defineStore } from 'pinia';
import { platformApi } from '../../services/api/endpoints/platform';
import type { AuditLogEntry, CreateTenantRequest, CreateTenantResult } from '../../types/domains/platform';
import type { SubscriptionPlanId, TenantSubscription } from '../../types/domains/payments';
import type { Tenant, TenantSummary, TenantStatus } from '../../types/domains/tenant';

interface PlatformState {
  tenants: TenantSummary[];
  currentTenant: Tenant | null;
  subscriptions: TenantSubscription[];
  auditLogs: AuditLogEntry[];
  loading: boolean;
  error: string | null;
}

export const usePlatformStore = defineStore('platform', {
  state: (): PlatformState => ({
    tenants: [],
    currentTenant: null,
    subscriptions: [],
    auditLogs: [],
    loading: false,
    error: null,
  }),

  actions: {
    async loadTenants(): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.tenants = await platformApi.listTenants();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TENANTS_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async loadTenant(id: string): Promise<Tenant | null> {
      this.loading = true;
      try {
        this.currentTenant = await platformApi.getTenant(id);
        return this.currentTenant;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TENANT_FAILED';
        return null;
      } finally {
        this.loading = false;
      }
    },

    /**
     * F-SA1: создание тенанта; при успехе список перечитывается,
     * при ошибке — error (null), страница показывает баннер/тост.
     */
    async createTenant(request: CreateTenantRequest): Promise<CreateTenantResult | null> {
      this.error = null;
      try {
        const result = await platformApi.createTenant(request);
        await this.loadTenants();
        return result;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TENANT_CREATE_FAILED';
        return null;
      }
    },

    async setTenantStatus(id: string, status: TenantStatus): Promise<void> {
      const updated = await platformApi.setTenantStatus(id, status);
      const summary = this.tenants.find((tenant) => tenant.id === id);
      if (summary) summary.status = status;
      if (this.currentTenant?.id === id) this.currentTenant = updated;
    },

    async loadSubscriptions(): Promise<void> {
      this.subscriptions = await platformApi.listSubscriptions();
    },

    async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<void> {
      const updated = await platformApi.changePlan(tenantSlug, planId);
      const index = this.subscriptions.findIndex((item) => item.tenantSlug === tenantSlug);
      if (index >= 0) this.subscriptions[index] = updated;
    },

    async loadAuditLogs(): Promise<void> {
      this.loading = true;
      try {
        this.auditLogs = await platformApi.listAuditLogs();
      } finally {
        this.loading = false;
      }
    },
  },
});