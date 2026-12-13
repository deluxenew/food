/** Tenants API: публичная инфа точки (GET /tenant/info) + платформенные списки. */

import { apiFetch } from '../http';
import { mapTenantInfo, mapTenantRow, mapTenantSummary, toTenantStatus } from '../mappers';
import type { BackendTenantInfo, BackendTenantRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { tenantRepository } from '../../mock/repositories/tenantRepository';
import type { Tenant, TenantSettingsPatch, TenantSummary } from '../../../types/domains/tenant';

export const tenantsApi = {
  async getBySlug(slug: string): Promise<Tenant> {
    if (isMockMode()) return tenantRepository.getBySlug(slug);
    const info = await apiFetch<BackendTenantInfo>('/tenant/info', { tenantSlug: slug });
    return mapTenantInfo(info);
  },

  async list(): Promise<Tenant[]> {
    if (isMockMode()) return tenantRepository.list();
    // Публичного списка нет — берём платформенный список (SUPER_ADMIN).
    const rows = await apiFetch<BackendTenantRow[]>('/platform/tenants', { query: { pageSize: 100 } });
    return rows.map((row) => mapTenantRow(row));
  },

  async listSummaries(): Promise<TenantSummary[]> {
    if (isMockMode()) return tenantRepository.listSummaries();
    const rows = await apiFetch<BackendTenantRow[]>('/platform/tenants', { query: { pageSize: 100 } });
    return rows.map((row) => mapTenantSummary(row));
  },

  async updateStatus(id: string, status: Tenant['status']): Promise<Tenant> {
    if (isMockMode()) return tenantRepository.updateStatus(id, status);
    const row = await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status: toTenantStatus(status) },
    });
    return mapTenantRow(row);
  },

  /**
   * P3-3: сохранение настроек тенанта (админ-зона, право tenant:settings).
   *
   * TODO (docs/api-contracts.md #5): backend ещё не имеет PATCH /tenant/settings.
   * Модель backend-settings уже домена: нет heroImageUrl/themeMode, support- email,
   * нескольких зон доставки и адреса самовывоза — в real-режиме эти поля
   * сохраняются только в mock-режиме до расширения backend-контракта.
   */
  async updateSettings(tenantSlug: string, patch: TenantSettingsPatch): Promise<Tenant> {
    if (isMockMode()) return tenantRepository.updateSettings(tenantSlug, patch);
    const zone = patch.deliveryZones[0];
    const body = {
      logoUrl: patch.branding.logoUrl,
      colors: { primary: patch.branding.primaryColor, accent: patch.branding.accentColor },
      workingHours: patch.hours,
      deliveryBaseFeeKopecks: zone?.deliveryFee ?? 0,
      minOrderKopecks: zone?.minOrderAmount ?? 0,
    };
    const info = await apiFetch<BackendTenantInfo>('/tenant/settings', {
      tenantSlug,
      method: 'PATCH',
      body,
    });
    return mapTenantInfo(info);
  },
};