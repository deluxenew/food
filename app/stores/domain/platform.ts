/** Доменный store платформенной зоны. */

import { defineStore } from 'pinia';
import { platformApi } from '../../services/api/endpoints/platform';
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
} from '../../types/domains/platform';
import type { SubscriptionPlanId, TenantSubscription } from '../../types/domains/payments';
import type { Tenant, TenantSummary, TenantStatus } from '../../types/domains/tenant';

interface PlatformState {
  tenants: TenantSummary[];
  currentTenant: Tenant | null;
  subscriptions: TenantSubscription[];
  auditLogs: AuditLogEntry[];
  users: PlatformUser[];
  /** Последний query списка пользователей — для перечитывания после мутаций. */
  usersQuery: PlatformUserQuery;
  /** F-SA6: глобальные настройки платформы (B-SA3). */
  settings: PlatformSettingRow[];
  /** F-SA8: шаблоны уведомлений платформы (B-SA4′). */
  templates: NotificationTemplateRow[];
  loading: boolean;
  error: string | null;
}

export const usePlatformStore = defineStore('platform', {
  state: (): PlatformState => ({
    tenants: [],
    currentTenant: null,
    subscriptions: [],
    auditLogs: [],
    users: [],
    usersQuery: {},
    settings: [],
    templates: [],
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
      // Патчим поля, а не заменяем строку: id подписки (B-SA2) сохраняется.
      const existing = this.subscriptions[index];
      if (existing) {
        this.subscriptions[index] = {
          ...existing,
          planId: updated.planId,
          status: updated.status,
          renewsAt: updated.renewsAt,
        };
      }
    },

    async loadAuditLogs(): Promise<void> {
      this.loading = true;
      try {
        this.auditLogs = await platformApi.listAuditLogs();
      } finally {
        this.loading = false;
      }
    },

    /** F-SA4: список пользователей с фильтрами; ошибка → error (пустой список). */
    async loadUsers(query: PlatformUserQuery): Promise<void> {
      this.loading = true;
      this.error = null;
      this.usersQuery = query;
      try {
        this.users = await platformApi.listUsers(query);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_USERS_FAILED';
        this.users = [];
      } finally {
        this.loading = false;
      }
    },

    /** F-SA4: смена роли; при успехе строка патчится на месте, null — ошибка. */
    async changeUserRole(id: string, role: PlatformAssignableRole): Promise<PlatformUser | null> {
      this.error = null;
      try {
        const updated = await platformApi.changeUserRole(id, role);
        const index = this.users.findIndex((item) => item.id === id);
        if (index >= 0) this.users[index] = updated;
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_USER_ROLE_FAILED';
        return null;
      }
    },

    /** F-SA4: де-/реактивация; при успехе строка патчится на месте, null — ошибка. */
    async setUserStatus(id: string, isActive: boolean): Promise<PlatformUser | null> {
      this.error = null;
      try {
        const updated = await platformApi.setUserStatus(id, isActive);
        const index = this.users.findIndex((item) => item.id === id);
        if (index >= 0) this.users[index] = updated;
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_USER_STATUS_FAILED';
        return null;
      }
    },

    /** F-SA4: создание владельца; при успехе список перечитывается, null — ошибка. */
    async createOwner(tenantId: string, request: CreateOwnerRequest): Promise<CreateOwnerResult | null> {
      this.error = null;
      try {
        const result = await platformApi.createOwner(tenantId, request);
        await this.loadUsers(this.usersQuery);
        return result;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_OWNER_CREATE_FAILED';
        return null;
      }
    },

    /** F-SA4: инвайт персонала; при успехе список перечитывается, null — ошибка. */
    async inviteStaff(request: PlatformStaffInviteRequest): Promise<PlatformStaffInviteResult | null> {
      this.error = null;
      try {
        const result = await platformApi.inviteStaff(request);
        await this.loadUsers(this.usersQuery);
        return result;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_INVITE_FAILED';
        return null;
      }
    },

    /** F-SA6: список настроек; ошибка → error (пустой список). */
    async loadSettings(): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.settings = await platformApi.listSettings();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_SETTINGS_FAILED';
        this.settings = [];
      } finally {
        this.loading = false;
      }
    },

    /** F-SA6: upsert настройки; при успехе строка патчится на месте, null — ошибка. */
    async setSetting(key: string, value: unknown): Promise<PlatformSettingRow | null> {
      this.error = null;
      try {
        const updated = await platformApi.setSetting(key, value);
        const index = this.settings.findIndex((row) => row.key === key);
        if (index >= 0) {
          this.settings[index] = updated;
        } else {
          this.settings = [...this.settings, updated].sort((a, b) => a.key.localeCompare(b.key));
        }
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_SETTING_SAVE_FAILED';
        return null;
      }
    },

    /** F-SA6: удаление настройки; при успехе строка убирается из списка, false — ошибка. */
    async deleteSetting(key: string): Promise<boolean> {
      this.error = null;
      try {
        await platformApi.deleteSetting(key);
        this.settings = this.settings.filter((row) => row.key !== key);
        return true;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_SETTING_DELETE_FAILED';
        return false;
      }
    },

    /** F-SA8: список шаблонов; ошибка → error (пустой список). */
    async loadTemplates(): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.templates = await platformApi.listTemplates();
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TEMPLATES_FAILED';
        this.templates = [];
      } finally {
        this.loading = false;
      }
    },

    /** F-SA8: создание шаблона; при успехе строка добавляется по сортировке slug, null — ошибка. */
    async createTemplate(request: NotificationTemplateCreateRequest): Promise<NotificationTemplateRow | null> {
      this.error = null;
      try {
        const row = await platformApi.createTemplate(request);
        this.templates = [...this.templates, row].sort((a, b) => a.slug.localeCompare(b.slug));
        return row;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TEMPLATE_CREATE_FAILED';
        return null;
      }
    },

    /** F-SA8: частичное обновление; при успехе строка патчится на месте, null — ошибка. */
    async updateTemplate(id: string, patch: NotificationTemplateUpdateRequest): Promise<NotificationTemplateRow | null> {
      this.error = null;
      try {
        const updated = await platformApi.updateTemplate(id, patch);
        const index = this.templates.findIndex((row) => row.id === id);
        if (index >= 0) {
          this.templates = [...this.templates.slice(0, index), updated, ...this.templates.slice(index + 1)].sort(
            (a, b) => a.slug.localeCompare(b.slug),
          );
        }
        return updated;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TEMPLATE_UPDATE_FAILED';
        return null;
      }
    },

    /** F-SA8: удаление шаблона; при успехе строка убирается из списка, false — ошибка. */
    async deleteTemplate(id: string): Promise<boolean> {
      this.error = null;
      try {
        await platformApi.deleteTemplate(id);
        this.templates = this.templates.filter((row) => row.id !== id);
        return true;
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'PLATFORM_TEMPLATE_DELETE_FAILED';
        return false;
      }
    },
  },
});