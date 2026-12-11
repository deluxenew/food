/** Platform API: управление тенантами, подписки, аудит. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { platformRepository } from '../../mock/repositories/platformRepository';
import type { AuditLogEntry } from '../../../types/domains/platform';
import type { SubscriptionPlanId, TenantSubscription } from '../../../types/domains/payments';
import type { Tenant, TenantSummary } from '../../../types/domains/tenant';

export const platformApi = {
  async listTenants(): Promise<TenantSummary[]> {
    if (isMockMode()) return platformRepository.listTenants();
    return apiFetch<TenantSummary[]>('/platform/tenants');
  },

  async getTenant(id: string): Promise<Tenant> {
    if (isMockMode()) return platformRepository.getTenant(id);
    return apiFetch<Tenant>(`/platform/tenants/${encodeURIComponent(id)}`);
  },

  async setTenantStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    if (isMockMode()) return platformRepository.setTenantStatus(id, status);
    return apiFetch<Tenant>(`/platform/tenants/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    if (isMockMode()) return platformRepository.listSubscriptions();
    return apiFetch<TenantSubscription[]>('/platform/subscriptions');
  },

  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    if (isMockMode()) return platformRepository.changePlan(tenantSlug, planId);
    return apiFetch<TenantSubscription>(`/platform/subscriptions/${encodeURIComponent(tenantSlug)}/plan`, {
      method: 'PATCH',
      body: { planId },
    });
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    if (isMockMode()) return platformRepository.listAuditLogs();
    return apiFetch<AuditLogEntry[]>('/platform/audit');
  },
};