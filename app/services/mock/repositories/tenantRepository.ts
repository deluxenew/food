/** Mock-репозиторий тенантов. */

import type { Tenant, TenantSettingsPatch, TenantSummary } from '../../../types/domains/tenant';
import { findTenantBySlug, tenants } from '../data/tenants';
import { MockNotFoundError, simulateLatency } from '../mockMode';

export const tenantRepository = {
  async getBySlug(slug: string): Promise<Tenant> {
    await simulateLatency(80);
    const tenant = findTenantBySlug(slug);
    if (!tenant) {
      throw new MockNotFoundError(`tenant:${slug}`);
    }
    return tenant;
  },

  async list(): Promise<Tenant[]> {
    await simulateLatency();
    return [...tenants];
  },

  async listSummaries(): Promise<TenantSummary[]> {
    await simulateLatency();
    return tenants.map((tenant) => ({
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status,
      planId: tenant.planId,
      ordersCount30d: tenant.slug === 'demo-shaurma' ? 1240 : 310,
      revenue30d: tenant.slug === 'demo-shaurma' ? 12_450_000 : 3_120_000,
      createdAt: tenant.createdAt,
    }));
  },

  async updateStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    await simulateLatency();
    const tenant = tenants.find((item) => item.id === id);
    if (!tenant) {
      throw new MockNotFoundError(`tenant:${id}`);
    }
    tenant.status = status;
    return { ...tenant };
  },

  /** P3-3: мутация настроек тенанта (брендинг/часы/зоны/контакты). */
  async updateSettings(slug: string, patch: TenantSettingsPatch): Promise<Tenant> {
    await simulateLatency();
    const tenant = findTenantBySlug(slug);
    if (!tenant) {
      throw new MockNotFoundError(`tenant:${slug}`);
    }
    tenant.branding = { ...patch.branding };
    tenant.hours = { ...patch.hours };
    tenant.deliveryZones = patch.deliveryZones.map((zone) => ({ ...zone }));
    tenant.pickupAddress = patch.pickupAddress;
    tenant.supportEmail = patch.supportEmail;
    return { ...tenant };
  },
};