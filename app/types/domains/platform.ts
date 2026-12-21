import type { ID, ISODateTime } from '../common';
import type { SubscriptionPlanId } from './payments';

export type AuditAction =
  | 'tenant.created'
  | 'tenant.updated'
  | 'tenant.suspended'
  | 'plan.changed'
  | 'user.invited'
  /** B-SA1: платформенные действия над пользователями (аудит user.role_changed и т.д.). */
  | 'user.role_changed'
  | 'user.deactivated'
  | 'user.reactivated'
  | 'owner.created'
  | 'staff.invited'
  /** B-SA2: платформенные действия над подписками (billing). */
  | 'subscription.renewed'
  | 'subscription.status_changed'
  | 'settings.updated'
  | 'campaign.created'
  /** B-SA3: платформенные действия над глобальными настройками (entityType setting). */
  | 'setting.created'
  | 'setting.updated'
  | 'setting.deleted'
  /** B-SA4: удаление кампаний/креативов платформенной рекламы (entityType campaign/creative). */
  | 'campaign.deleted'
  | 'creative.deleted'
  /** B-SA4′: платформенный CRUD шаблонов уведомлений (entityType template). */
  | 'template.created'
  | 'template.updated'
  | 'template.deleted';

export interface AuditLogEntry {
  id: ID;
  actorEmail: string;
  action: AuditAction;
  targetType: string;
  targetId: ID | null;
  tenantSlug: ID | null;
  meta: Record<string, unknown> | null;
  createdAt: ISODateTime;
}

/** Тарифы при создании тенанта платформой — backend-enum POST /platform/tenants. */
export type TenantPlanId = 'FREE' | 'BASIC' | 'BUSINESS' | 'PREMIUM';

/**
 * F-SA1: запрос создания тенанта (паритет createTenantSchema backend:
 * name 1–200, slug 3–48 латиница/цифры/дефис, plan enum, опциональный владелец).
 */
export interface CreateTenantRequest {
  name: string;
  slug: string;
  plan: TenantPlanId;
  /** Владелец создаётся backend'ом только если задан ownerEmail. */
  ownerName?: string;
  ownerEmail?: string;
  /** Не задан — платформа сгенерирует временный пароль (backend-паритет). */
  ownerPassword?: string;
}

/** F-SA1: результат создания тенанта (паритет ответа POST /platform/tenants). */
export interface CreateTenantResult {
  tenantId: ID;
  slug: string;
  name: string;
  planId: SubscriptionPlanId;
  ownerUserId: string | null;
  /** Временный пароль — только когда ownerEmail задан без ownerPassword. */
  temporaryPassword: string | null;
}

/** B-SA1: роль public.users — backend-enum `user_role` (как есть, UPPER_CASE). */
export type PlatformUserRole = 'SUPER_ADMIN' | 'TENANT_OWNER' | 'MANAGER' | 'STAFF' | 'COURIER' | 'CUSTOMER';

/** Роли, выдаваемые платформой — backend platformUserRoleSchema (SUPER_ADMIN/CUSTOMER не выдаются). */
export type PlatformAssignableRole = 'TENANT_OWNER' | 'MANAGER' | 'STAFF' | 'COURIER';

/** Роли инвайта персонала — backend staffInviteSchema.role. */
export type PlatformInviteRole = 'MANAGER' | 'STAFF' | 'COURIER';

/** F-SA4: строка GET /platform/users — public.users + joined-тенант (slug/name). */
export interface PlatformUser {
  id: ID;
  email: string | null;
  phone: string | null;
  name: string;
  role: PlatformUserRole;
  tenantId: ID | null;
  tenantSlug: ID | null;
  tenantName: string | null;
  isActive: boolean;
  lastLoginAt: ISODateTime | null;
  createdAt: ISODateTime;
}

/** F-SA4: фильтры GET /platform/users (паритет backend platformUserQuerySchema). */
export interface PlatformUserQuery {
  page?: number;
  pageSize?: number;
  tenantId?: ID;
  role?: PlatformUserRole;
  isActive?: boolean;
  search?: string;
}

/** POST /platform/tenants/:id/owner (паритет backend platformOwnerSchema). */
export interface CreateOwnerRequest {
  name: string;
  email: string;
  /** Не задан — платформа сгенерирует временный пароль (паритет POST /platform/tenants). */
  password?: string;
}

/** F-SA4: результат создания владельца (паритет ответа POST /platform/tenants/:id/owner). */
export interface CreateOwnerResult {
  user: PlatformUser;
  /** Только когда password не задан (сгенерирован платформой). */
  temporaryPassword: string | null;
}

/** POST /platform/staff/invite (паритет backend platformStaffInviteSchema = staffInviteSchema + tenantId). */
export interface PlatformStaffInviteRequest {
  tenantId: ID;
  role: PlatformInviteRole;
  email?: string;
  phone?: string;
}

/** F-SA4: результат инвайта (паритет POST /platform/staff/invite): одноразовый код, TTL 7 дней. */
export interface PlatformStaffInviteResult {
  code: string;
  role: PlatformInviteRole;
  expiresAt: ISODateTime;
}

/* ------------------------ B-SA3: настройки платформы ------------------------ */

/** Строка GET /platform/settings — key-value настройка платформы. */
export interface PlatformSettingRow {
  key: string;
  /** jsonb-значение: тип зависит от ключа (реестр SETTING_VALUE_SCHEMAS backend). */
  value: unknown;
  updatedAt: ISODateTime;
}

/** Значение настройки billing.plans: цены тарифов (копейки/месяц). */
export type PlatformPlanPrices = { FREE: number; BASIC: number; BUSINESS: number; PREMIUM: number };

/** Значение настройки feature_flags: имя флага → boolean. */
export type PlatformFeatureFlags = Record<string, boolean>;

/* ------------------- B-SA4′: шаблоны уведомлений платформы ------------------ */

/** Канал доставки шаблона — backend-enum (dto/platform-templates.dto.ts). SMS — легаси: канал выключен, сообщения только логируются. */
export type NotificationChannel = 'PUSH' | 'EMAIL' | 'SMS';

/** Строка GET /platform/notification-templates (B-SA4′): даты — ISO-строки. */
export interface NotificationTemplateRow {
  id: ID;
  /** Уникальный ключ: ^[a-z0-9][a-z0-9_-]{0,99}$ (паритет varchar(100), конвенция сида). */
  slug: string;
  /** 1–200 символов; плейсхолдеры {{имя}} рендерит backend. */
  titleTemplate: string;
  /** 1–5000 символов. */
  bodyTemplate: string;
  channels: NotificationChannel[];
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

/** POST /platform/notification-templates (паритет templateCreateSchema backend). */
export interface NotificationTemplateCreateRequest {
  slug: string;
  titleTemplate: string;
  bodyTemplate: string;
  /** НЕпустой массив без дублей. */
  channels: NotificationChannel[];
  /** Не задан — backend ставит true. */
  isActive?: boolean;
}

/** PATCH /platform/notification-templates/:id (паритет templateUpdateSchema: partial). */
export type NotificationTemplateUpdateRequest = Partial<NotificationTemplateCreateRequest>;