/** Mock-репозиторий тенантов. */

import type { SubscriptionPlanId } from '../../../types/domains/payments';
import type { Tenant, TenantBranding, TenantSettingsPatch, TenantSummary } from '../../../types/domains/tenant';
import { defaultHours, findTenantBySlug, tenants } from '../data/tenants';
import { MockApiError, MockNotFoundError, simulateLatency } from '../mockMode';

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
      // Статистика — сиды по известным slug; у новых тенантов (F-SA1) истории нет → нули.
      ordersCount30d: tenant.slug === 'demo-shaurma' ? 1240 : tenant.slug === 'costroma-grill' ? 310 : 0,
      revenue30d: tenant.slug === 'demo-shaurma' ? 12_450_000 : tenant.slug === 'costroma-grill' ? 3_120_000 : 0,
      createdAt: tenant.createdAt,
    }));
  },

  /**
   * F-SA1: создание тенанта платформой (mock-паритет POST /platform/tenants).
   * Статус active — backend-default ACTIVE; занятый slug → 409 (паритет backend).
   */
  async create(input: { name: string; slug: string; planId: SubscriptionPlanId }): Promise<Tenant> {
    await simulateLatency();
    if (findTenantBySlug(input.slug)) {
      throw new MockApiError(409, `Слаг "${input.slug}" уже занят`);
    }
    const nextId = `tn-${tenants.reduce((max, tenant) => Math.max(max, Number.parseInt(tenant.id.slice(3), 10) || 0), 0) + 1}`;
    const branding: TenantBranding = {
      logoUrl: null,
      heroImageUrl: null,
      primaryColor: '#c2703d',
      accentColor: '#f4b04a',
      themeMode: 'light',
    };
    const tenant: Tenant = {
      id: nextId,
      slug: input.slug,
      name: input.name,
      status: 'active',
      subdomain: null,
      branding,
      hours: defaultHours,
      deliveryZones: [],
      pickupAddress: '',
      supportEmail: null,
      planId: input.planId,
      createdAt: new Date().toISOString(),
    };
    tenants.push(tenant);
    return { ...tenant };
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