/**
 * Platform API: управление тенантами, подписки, аудит (SUPER_ADMIN).
 * Смена плана: PATCH /platform/tenants/:id/plan — id тенанта находим по slug.
 */

import { apiFetch } from '../http';
import {
  mapAuditRow,
  mapPlatformSettingRow,
  mapPlatformTemplateRow,
  mapPlatformUserRow,
  mapSubscriptionRow,
  mapTenantRow,
  mapTenantSummary,
  toTenantStatus,
} from '../mappers';
import type {
  BackendAuditRow,
  BackendCreateOwnerResponse,
  BackendCreateTenantResponse,
  BackendDeleteSettingResponse,
  BackendDeleteTemplateResponse,
  BackendNotificationTemplateRow,
  BackendPlatformSettingRow,
  BackendPlatformUserRow,
  BackendStaffInviteResponse,
  BackendSubscriptionRow,
  BackendTenantRow,
} from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { platformRepository } from '../../mock/repositories/platformRepository';
import type {
  AuditLogEntry,
  CreateOwnerRequest,
  CreateOwnerResult,
  CreateTenantRequest,
  CreateTenantResult,
  NotificationTemplateCreateRequest,
  NotificationTemplateRow,
  NotificationTemplateUpdateRequest,
  PlatformAssignableRole,
  PlatformSettingRow,
  PlatformStaffInviteRequest,
  PlatformStaffInviteResult,
  PlatformUser,
  PlatformUserQuery,
} from '../../../types/domains/platform';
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

  /** F-SA1: создание тенанта платформой (SUPER_ADMIN). */
  async createTenant(request: CreateTenantRequest): Promise<CreateTenantResult> {
    if (isMockMode()) return platformRepository.createTenant(request);
    const response = await apiFetch<BackendCreateTenantResponse>('/platform/tenants', {
      method: 'POST',
      body: {
        name: request.name,
        slug: request.slug,
        plan: request.plan,
        // Опциональные поля owner не отправляем, если не заданы (zod-схема backend).
        ...(request.ownerName === undefined ? {} : { ownerName: request.ownerName }),
        ...(request.ownerEmail === undefined ? {} : { ownerEmail: request.ownerEmail }),
        ...(request.ownerPassword === undefined ? {} : { ownerPassword: request.ownerPassword }),
      },
    });
    return {
      tenantId: response.tenant.id,
      slug: response.tenant.slug,
      name: response.tenant.name,
      planId: response.tenant.plan as SubscriptionPlanId,
      ownerUserId: response.ownerUserId,
      temporaryPassword: response.temporaryPassword,
    };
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
    await apiFetch<BackendTenantRow>(`/platform/tenants/${encodeURIComponent(tenantId)}/plan`, {
      method: 'PATCH',
      body: { plan: planId },
    });
    // PATCH /tenants/:id/plan возвращает тенанта; строку подписки (с id) перечитываем
    // из /platform/subscriptions — backend смена тарифа отражается и в подписке.
    const rows = await apiFetch<BackendSubscriptionRow[]>('/platform/subscriptions');
    const row = rows.find((item) => item.tenantId === tenantId);
    if (!row) throw new Error(`Подписка тенанта "${tenantSlug}" не найдена`);
    return mapSubscriptionRow(row);
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    if (isMockMode()) return platformRepository.listAuditLogs();
    const rows = await apiFetch<BackendAuditRow[]>('/platform/audit', { query: { limit: 100 } });
    return rows.map((row) => mapAuditRow(row));
  },

  /* ------------------------ F-SA6: настройки платформы ------------------------ */

  /** B-SA3: список глобальных настроек (сортировка по key). */
  async listSettings(): Promise<PlatformSettingRow[]> {
    if (isMockMode()) return platformRepository.listSettings();
    const rows = await apiFetch<BackendPlatformSettingRow[]>('/platform/settings');
    return rows.map((row) => mapPlatformSettingRow(row));
  },

  /** B-SA3: одна настройка по ключу (404 — отсутствует). */
  async getSetting(key: string): Promise<PlatformSettingRow> {
    if (isMockMode()) return platformRepository.getSetting(key);
    const row = await apiFetch<BackendPlatformSettingRow>(`/platform/settings/${encodeURIComponent(key)}`);
    return mapPlatformSettingRow(row);
  },

  /** B-SA3: upsert настройки; значение валидируется реестром backend по ключу (422). */
  async setSetting(key: string, value: unknown): Promise<PlatformSettingRow> {
    if (isMockMode()) return platformRepository.setSetting(key, value);
    const row = await apiFetch<BackendPlatformSettingRow>(`/platform/settings/${encodeURIComponent(key)}`, {
      method: 'PATCH',
      body: { value },
    });
    return mapPlatformSettingRow(row);
  },

  /** B-SA3: удаление настройки (404 — отсутствует); потребители деградируют к fallback. */
  async deleteSetting(key: string): Promise<void> {
    if (isMockMode()) {
      await platformRepository.deleteSetting(key);
      return;
    }
    await apiFetch<BackendDeleteSettingResponse>(`/platform/settings/${encodeURIComponent(key)}`, { method: 'DELETE' });
  },

  /* ----------------- F-SA8: шаблоны уведомлений платформы ------------------- */

  /** B-SA4′: список шаблонов (сортировка по slug — backend). */
  async listTemplates(): Promise<NotificationTemplateRow[]> {
    if (isMockMode()) return platformRepository.listTemplates();
    const rows = await apiFetch<BackendNotificationTemplateRow[]>('/platform/notification-templates');
    return rows.map((row) => mapPlatformTemplateRow(row));
  },

  /** B-SA4′: создание шаблона; 409 — slug занят, 422 — невалидные поля. */
  async createTemplate(request: NotificationTemplateCreateRequest): Promise<NotificationTemplateRow> {
    if (isMockMode()) return platformRepository.createTemplate(request);
    const row = await apiFetch<BackendNotificationTemplateRow>('/platform/notification-templates', {
      method: 'POST',
      body: {
        slug: request.slug,
        titleTemplate: request.titleTemplate,
        bodyTemplate: request.bodyTemplate,
        channels: request.channels,
        // Опциональный isActive не отправляем, если не задан (zod-схема backend).
        ...(request.isActive === undefined ? {} : { isActive: request.isActive }),
      },
    });
    return mapPlatformTemplateRow(row);
  },

  /** B-SA4′: частичное обновление; смена slug — с проверкой занятости (409). */
  async updateTemplate(id: string, patch: NotificationTemplateUpdateRequest): Promise<NotificationTemplateRow> {
    if (isMockMode()) return platformRepository.updateTemplate(id, patch);
    const row = await apiFetch<BackendNotificationTemplateRow>(`/platform/notification-templates/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    });
    return mapPlatformTemplateRow(row);
  },

  /** B-SA4′: удаление шаблона (404 — отсутствует); send() деградирует — шаблон пропускается. */
  async deleteTemplate(id: string): Promise<void> {
    if (isMockMode()) {
      await platformRepository.deleteTemplate(id);
      return;
    }
    await apiFetch<BackendDeleteTemplateResponse>(`/platform/notification-templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  /* --------------------------- F-SA4: пользователи -------------------------- */

  /** B-SA1: кросс-тенантный список пользователей (фильтры + пагинация). */
  async listUsers(query: PlatformUserQuery): Promise<PlatformUser[]> {
    if (isMockMode()) return platformRepository.listUsers(query);
    const rows = await apiFetch<BackendPlatformUserRow[]>('/platform/users', {
      query: {
        tenantId: query.tenantId,
        role: query.role,
        isActive: query.isActive,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      },
    });
    return rows.map((row) => mapPlatformUserRow(row));
  },

  /** B-SA1: смена роли (SUPER_ADMIN/CUSTOMER не выдаются; 409 self/last-owner). */
  async changeUserRole(id: string, role: PlatformAssignableRole): Promise<PlatformUser> {
    if (isMockMode()) return platformRepository.changeUserRole(id, role);
    const row = await apiFetch<BackendPlatformUserRow>(`/platform/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: { role },
    });
    return mapPlatformUserRow(row);
  },

  /** B-SA1: де-/реактивация (409 self/last-owner; деактивация гасит refresh-семьи). */
  async setUserStatus(id: string, isActive: boolean): Promise<PlatformUser> {
    if (isMockMode()) return platformRepository.setUserStatus(id, isActive);
    const row = await apiFetch<BackendPlatformUserRow>(`/platform/users/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { isActive },
    });
    return mapPlatformUserRow(row);
  },

  /** B-SA1: владелец для существующего тенанта (temporaryPassword — без password). */
  async createOwner(tenantId: string, request: CreateOwnerRequest): Promise<CreateOwnerResult> {
    if (isMockMode()) return platformRepository.createOwner(tenantId, request);
    const response = await apiFetch<BackendCreateOwnerResponse>(`/platform/tenants/${encodeURIComponent(tenantId)}/owner`, {
      method: 'POST',
      body: {
        name: request.name,
        email: request.email,
        ...(request.password === undefined ? {} : { password: request.password }),
      },
    });
    return {
      user: mapPlatformUserRow(response.user),
      temporaryPassword: response.temporaryPassword,
    };
  },

  /** B-SA1: кросс-тенантный инвайт персонала (код одноразовый, TTL 7 дней). */
  async inviteStaff(request: PlatformStaffInviteRequest): Promise<PlatformStaffInviteResult> {
    if (isMockMode()) return platformRepository.inviteStaff(request);
    const response = await apiFetch<BackendStaffInviteResponse>('/platform/staff/invite', {
      method: 'POST',
      body: {
        tenantId: request.tenantId,
        role: request.role,
        ...(request.email === undefined ? {} : { email: request.email }),
        ...(request.phone === undefined ? {} : { phone: request.phone }),
      },
    });
    return { code: response.code, role: response.role as PlatformStaffInviteResult['role'], expiresAt: response.expiresAt };
  },
};