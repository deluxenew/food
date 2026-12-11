/** Tenants API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { tenantRepository } from '../../mock/repositories/tenantRepository';
import type { Tenant, TenantSummary } from '../../../types/domains/tenant';

export const tenantsApi = {
  async getBySlug(slug: string): Promise<Tenant> {
    if (isMockMode()) return tenantRepository.getBySlug(slug);
    return apiFetch<Tenant>(`/tenants/${encodeURIComponent(slug)}`);
  },

  async list(): Promise<Tenant[]> {
    if (isMockMode()) return tenantRepository.list();
    return apiFetch<Tenant[]>('/tenants');
  },

  async listSummaries(): Promise<TenantSummary[]> {
    if (isMockMode()) return tenantRepository.listSummaries();
    return apiFetch<TenantSummary[]>('/platform/tenants');
  },

  async updateStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    if (isMockMode()) return tenantRepository.updateStatus(id, status);
    return apiFetch<Tenant>(`/platform/tenants/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },
};