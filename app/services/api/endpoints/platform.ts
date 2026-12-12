/**
 * Platform API: управление тенантами, подписки, аудит (SUPER_ADMIN).
 * Смена плана: PATCH /platform/tenants/:id/plan — id тенанта находим по slug.
 */

import { apiFetch } from '../http';
import { mapAuditRow, mapSubscriptionRow, mapTenantRow, mapTenantSummary, toTenantStatus } from '../mappers';
import type { BackendAuditRow, BackendSubscriptionRow, BackendTenantRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { platformRepository } from '../../mock/repositories/platformRepository';
import type { AuditLogEntry } from '../../../types/domains/platform';
import type { SubscriptionPlanId, TenantSubscription } from '../../../types/domains/payments';
import type { Tenant, TenantSummary } from '../../../types/domains/tenant';

async function findTenantIdBySlug(tenantSlug: string): Promise<string> {
  const rows = await apiFetch<BackendTenantRow[]>('/platform/tenants', { query: { pageSize: 100 } });
  const found = rows.find((row) => row.slug === tenantSlug);
  if (!found) throw new Error(`Тенант "${tenantSlug}" не найден`);
  return found.id;
}

export const platformApi = {
  async listTenants(): Promise<TenantSummary[]> {
    if (isMockMode()) return platformRepository.listTenants();
    const rows = await apiFetch<BackendTenantRow[]>('/platform/tenants', { query: { pageSize: 100 } });
    return rows.map((row) => mapTenantSummary(row));
  },

  async getTenant(id: string): Promise<Tenant> {
    if (isMockMode()) return platformRepository.getTenant(id);
    const row = await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(id)}`);
    return mapTenantRow(row);
  },

  async setTenantStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    if (isMockMode()) return platformRepository.setTenantStatus(id, status);
    const row = await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status: toTenantStatus(status) },
    });
    return mapTenantRow(row);
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    if (isMockMode()) return platformRepository.listSubscriptions();
    const rows = await apiFetch<BackendSubscriptionRow[]>('/platform/subscriptions');
    return rows.map((row) => mapSubscriptionRow(row));
  },

  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    if (isMockMode()) return platformRepository.changePlan(tenantSlug, planId);
    const tenantId = await findTenantIdBySlug(tenantSlug);
    const row = await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(tenantId)}/plan`, {
      method: 'PATCH',
      body: { plan: planId },
    });
    // Подписки backend не возвращает — собираем из обновлённого тенанта.
    return {
      tenantSlug: row.slug,
      planId: row.plan as SubscriptionPlanId,
      status: 'active',
      renewsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    };
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    if (isMockMode()) return platformRepository.listAuditLogs();
    const rows = await apiFetch<BackendAuditRow[]>('/platform/audit', { query: { limit: 100 } });
    return rows.map((row) => mapAuditRow(row));
  },
};