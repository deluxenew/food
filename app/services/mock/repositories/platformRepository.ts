/** Mock-репозиторий платформенной зоны: тенанты, подписки, аудит. */

import type { AuditLogEntry, CreateTenantRequest, CreateTenantResult } from '../../../types/domains/platform';
import type { Tenant, TenantSummary } from '../../../types/domains/tenant';
import type { SubscriptionPlanId, TenantSubscription } from '../../../types/domains/payments';
import { tenants } from '../data/tenants';
import { paymentRepository } from './paymentRepository';
import { tenantRepository } from './tenantRepository';
import { MockNotFoundError, simulateLatency } from '../mockMode';

const auditLogs: AuditLogEntry[] = [
  { id: 'al-1', actorEmail: 'admin@platform.local', action: 'tenant.created', targetType: 'tenant', targetId: 'tn-2', tenantSlug: 'costroma-grill', meta: null, createdAt: '2026-10-15T09:05:00.000Z' },
  { id: 'al-2', actorEmail: 'admin@platform.local', action: 'plan.changed', targetType: 'subscription', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: { from: 'BASIC', to: 'BUSINESS' }, createdAt: '2026-11-02T12:30:00.000Z' },
  { id: 'al-3', actorEmail: 'help@demo-shaurma.local', action: 'settings.updated', targetType: 'tenant_settings', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: { field: 'hours' }, createdAt: '2026-11-20T18:00:00.000Z' },
  { id: 'al-4', actorEmail: 'admin@platform.local', action: 'campaign.created', targetType: 'campaign', targetId: 'camp-3', tenantSlug: 'demo-shaurma', meta: { slot: 'promo_teaser' }, createdAt: '2026-12-08T10:15:00.000Z' },
  { id: 'al-5', actorEmail: 'admin@platform.local', action: 'tenant.suspended', targetType: 'tenant', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: null, createdAt: '2026-12-09T08:00:00.000Z' },
];

export const platformRepository = {
  async listTenants(): Promise<TenantSummary[]> {
    return tenantRepository.listSummaries();
  },

  async getTenant(id: string): Promise<Tenant> {
    await simulateLatency(60);
    const tenant = tenants.find((item) => item.id === id);
    if (!tenant) {
      throw new MockNotFoundError(`tenant:${id}`);
    }
    return tenant;
  },

  /** F-SA2: смена статуса + аудит-запись (tenant.suspended / tenant.updated). */
  async setTenantStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    const tenant = await tenantRepository.updateStatus(id, status);
    auditLogs.unshift({
      id: `al-${auditLogs.length + 1}`,
      actorEmail: 'admin@platform.local',
      action: status === 'suspended' ? 'tenant.suspended' : 'tenant.updated',
      targetType: 'tenant',
      targetId: tenant.id,
      tenantSlug: tenant.slug,
      meta: { status },
      createdAt: new Date().toISOString(),
    });
    return tenant;
  },

  /**
   * F-SA1: создание тенанта (mock-паритет POST /platform/tenants):
   * 409 при занятом slug (tenantRepository.create), аудит-запись tenant.created,
   * временный пароль — когда ownerEmail задан без ownerPassword (как backend).
   */
  async createTenant(request: CreateTenantRequest): Promise<CreateTenantResult> {
    const tenant = await tenantRepository.create({ name: request.name, slug: request.slug, planId: request.plan });
    auditLogs.unshift({
      id: `al-${auditLogs.length + 1}`,
      actorEmail: 'admin@platform.local',
      action: 'tenant.created',
      targetType: 'tenant',
      targetId: tenant.id,
      tenantSlug: tenant.slug,
      meta: { plan: request.plan },
      createdAt: new Date().toISOString(),
    });
    const ownerEmail = request.ownerEmail?.trim();
    return {
      tenantId: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      // Tenant.planId — string (ID); берём из запроса, где тип уже SubscriptionPlanId.
      planId: request.plan,
      // Паритет с mock-auth: usr-${префикс email}.
      ownerUserId: ownerEmail ? `usr-${ownerEmail.split('@')[0]}` : null,
      temporaryPassword: ownerEmail && !request.ownerPassword ? `tmp-${Math.random().toString(36).slice(2, 12)}` : null,
    };
  },

  async listSubscriptions(): Promise<TenantSubscription[]> {
    return paymentRepository.listSubscriptions();
  },

  /** F-SA2: смена тарифа + аудит-запись plan.changed (from/to). */
  async changePlan(tenantSlug: string, planId: SubscriptionPlanId): Promise<TenantSubscription> {
    const tenant = tenants.find((item) => item.slug === tenantSlug);
    // from — до мутации (paymentRepository.changePlan обновляет tenant.planId).
    const from = tenant?.planId ?? null;
    const subscription = await paymentRepository.changePlan(tenantSlug, planId);
    auditLogs.unshift({
      id: `al-${auditLogs.length + 1}`,
      actorEmail: 'admin@platform.local',
      action: 'plan.changed',
      targetType: 'subscription',
      targetId: tenant?.id ?? null,
      tenantSlug,
      meta: { from, to: planId },
      createdAt: new Date().toISOString(),
    });
    return subscription;
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    await simulateLatency(70);
    return [...auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
};