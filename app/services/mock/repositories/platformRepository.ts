/** Mock-репозиторий платформенной зоны: тенанты, подписки, аудит, пользователи. */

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
import type { Tenant, TenantSummary } from '../../../types/domains/tenant';
import type { SubscriptionPlanId, SubscriptionStatusUpdate, TenantSubscription } from '../../../types/domains/payments';
import { tenants } from '../data/tenants';
import { AUDIT_ACTOR_EMAIL, auditLogs, pushAuditLog } from '../data/audit';
import { paymentRepository } from './paymentRepository';
import { tenantRepository } from './tenantRepository';
import { isEmail, isInvitePhone, isRequired } from '../../../utils/validators';
import { MockApiError, MockNotFoundError, simulateLatency } from '../mockMode';

/** Актёр мутаций в mock-зоне — залогиненный платформенный админ (admin@ → platform_admin). */
const ACTOR_ID = 'usr-admin';

/**
 * B-SA1: сид public.users — платформенный админ, клиенты и персонал
 * mock-тенантов (tn-1 demo-shaurma, tn-2 costroma-grill).
 */
const users: PlatformUser[] = [
  {
    id: ACTOR_ID,
    email: AUDIT_ACTOR_EMAIL,
    phone: null,
    name: 'Platform Admin',
    role: 'SUPER_ADMIN',
    tenantId: null,
    tenantSlug: null,
    tenantName: null,
    isActive: true,
    lastLoginAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 180 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-owner-demo',
    email: 'owner@example.local',
    phone: '+79000000001',
    name: 'Владелец Демо',
    role: 'TENANT_OWNER',
    tenantId: 'tn-1',
    tenantSlug: 'demo-shaurma',
    tenantName: 'Демо Шаурма',
    isActive: true,
    lastLoginAt: new Date(Date.now() - 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 90 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-manager-demo',
    email: 'manager@example.local',
    phone: '+79000000002',
    name: 'Менеджер Демо',
    role: 'MANAGER',
    tenantId: 'tn-1',
    tenantSlug: 'demo-shaurma',
    tenantName: 'Демо Шаурма',
    isActive: true,
    lastLoginAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 60 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-staff-demo',
    email: 'staff@example.local',
    phone: '+79000000003',
    name: 'Сотрудник Демо',
    role: 'STAFF',
    tenantId: 'tn-1',
    tenantSlug: 'demo-shaurma',
    tenantName: 'Демо Шаурма',
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-courier-demo',
    email: 'courier@example.local',
    phone: '+79000000004',
    name: 'Курьер Демо',
    role: 'COURIER',
    tenantId: 'tn-1',
    tenantSlug: 'demo-shaurma',
    tenantName: 'Демо Шаурма',
    isActive: true,
    lastLoginAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 45 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-staff-old-demo',
    email: 'staff-old@example.local',
    phone: null,
    name: 'Бывший сотрудник',
    role: 'STAFF',
    tenantId: 'tn-1',
    tenantSlug: 'demo-shaurma',
    tenantName: 'Демо Шаурма',
    isActive: false,
    lastLoginAt: new Date(Date.now() - 120 * 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 150 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-owner-costroma',
    email: 'boss@costroma.local',
    phone: '+79000000010',
    name: 'Владелец Крострома',
    role: 'TENANT_OWNER',
    tenantId: 'tn-2',
    tenantSlug: 'costroma-grill',
    tenantName: 'Кострома Гриль',
    isActive: true,
    lastLoginAt: null,
    createdAt: new Date(Date.now() - 70 * 86_400_000).toISOString(),
  },
  {
    id: 'usr-client-demo',
    email: 'client@example.local',
    phone: '+79000000020',
    name: 'Клиент Демо',
    role: 'CUSTOMER',
    tenantId: null,
    tenantSlug: null,
    tenantName: null,
    isActive: true,
    lastLoginAt: new Date(Date.now() - 10 * 86_400_000).toISOString(),
    createdAt: new Date(Date.now() - 20 * 86_400_000).toISOString(),
  },
];

/* --------------------- B-SA3: глобальные настройки --------------------- */

/** Реестр ключей настроек — паритет SETTING_VALUE_SCHEMAS backend (dto/platform-settings.dto.ts). */
const SETTING_KEYS = ['billing.currency', 'billing.plans', 'feature_flags'] as const;

/** Сид public.platform_settings — паритет миграции 006_platform_settings.sql. */
const settings: PlatformSettingRow[] = [
  { key: 'billing.currency', value: 'RUB', updatedAt: '2026-12-01T00:00:00.000Z' },
  { key: 'billing.plans', value: { FREE: 0, BASIC: 99_000, BUSINESS: 249_000, PREMIUM: 499_000 }, updatedAt: '2026-12-01T00:00:00.000Z' },
  { key: 'feature_flags', value: {}, updatedAt: '2026-12-01T00:00:00.000Z' },
];

const PLAN_PRICE_KEYS = ['FREE', 'BASIC', 'BUSINESS', 'PREMIUM'] as const;

/**
 * Клиент-валидация значения по ключу — паритет zod-реестра backend.
 * Возвращает сообщение об ошибке или null (значение валидно).
 */
function settingValueProblem(key: string, value: unknown): string | null {
  switch (key) {
    case 'billing.currency':
      if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) {
        return 'Валюта: три заглавные буквы ISO-4217 (например RUB)';
      }
      return null;
    case 'billing.plans': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'Цены тарифов: объект {FREE, BASIC, BUSINESS, PREMIUM} в копейках';
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record);
      if (keys.length !== PLAN_PRICE_KEYS.length || !keys.every((k) => (PLAN_PRICE_KEYS as readonly string[]).includes(k))) {
        return 'Цены тарифов: полный map FREE/BASIC/BUSINESS/PREMIUM, без лишних ключей';
      }
      for (const k of keys) {
        const v = record[k];
        if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return 'Цены тарифов: целые копейки ≥ 0';
      }
      return null;
    }
    case 'feature_flags': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return 'Фича-флаги: объект {имя: boolean}';
      }
      for (const [name, v] of Object.entries(value as Record<string, unknown>)) {
        if (typeof v !== 'boolean') return `Фича-флаги: «${name}» — только true/false`;
      }
      return null;
    }
    default:
      return null;
  }
}

/* ----------------- B-SA4′: шаблоны уведомлений платформы ------------------ */

/** Клиент-валидация slug — паритет templateSlugSchema backend (varchar(100)). */
const TEMPLATE_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,99}$/;

/** Каналы шаблона — паритет templateChannelsSchema backend (SMS — легаси, допустим). */
const TEMPLATE_CHANNELS = ['PUSH', 'EMAIL', 'SMS'] as const;

/** Сид public.notification_templates — паритет seed.ts backend (9 slug, upsert по slug). */
const notificationTemplates: NotificationTemplateRow[] = [
  { id: 'tpl-order-created', slug: 'order_created', titleTemplate: 'Заказ №{{orderNumber}} принят', bodyTemplate: 'Ваш заказ №{{orderNumber}} на сумму {{total}} принят. Ожидайте подтверждения.', channels: ['PUSH', 'EMAIL'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-confirmed', slug: 'order_confirmed', titleTemplate: 'Заказ №{{orderNumber}} подтверждён', bodyTemplate: 'Заказ №{{orderNumber}} подтверждён и передан на кухню.', channels: ['PUSH'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-cooking', slug: 'order_cooking', titleTemplate: 'Заказ №{{orderNumber}} готовится', bodyTemplate: 'Ваш заказ №{{orderNumber}} уже готовится. Ориентировочное время: {{eta}} мин.', channels: ['PUSH'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-ready', slug: 'order_ready', titleTemplate: 'Заказ №{{orderNumber}} готов', bodyTemplate: 'Заказ №{{orderNumber}} готов! Заберите его по готовности или ждите курьера.', channels: ['PUSH'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-delivering', slug: 'order_delivering', titleTemplate: 'Заказ №{{orderNumber}} в пути', bodyTemplate: 'Курьер доставляет ваш заказ №{{orderNumber}}. Ожидание: {{eta}} мин.', channels: ['PUSH'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-completed', slug: 'order_completed', titleTemplate: 'Заказ №{{orderNumber}} завершён', bodyTemplate: 'Спасибо за заказ №{{orderNumber}}! Будем рады видеть вас снова.', channels: ['PUSH', 'EMAIL'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-order-cancelled', slug: 'order_cancelled', titleTemplate: 'Заказ №{{orderNumber}} отменён', bodyTemplate: 'Заказ №{{orderNumber}} отменён. Причина: {{reason}}.', channels: ['PUSH', 'EMAIL', 'SMS'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-payment-paid', slug: 'payment_paid', titleTemplate: 'Оплата получена', bodyTemplate: 'Оплата заказа №{{orderNumber}} на сумму {{total}} получена. Спасибо!', channels: ['PUSH', 'EMAIL'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
  { id: 'tpl-queue-position-changed', slug: 'queue_position_changed', titleTemplate: 'Ваш заказ в очереди', bodyTemplate: 'Заказ №{{orderNumber}}: позиция в очереди {{position}}, ожидание {{eta}} мин.', channels: ['PUSH'], isActive: true, createdAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' },
];

let nextTemplateId = 1;

/**
 * Клиент-валидация полей — паритет templateCreateSchema/templateUpdateSchema backend
 * (zod — единственный источник DTO). Проверяются только заданные поля (partial для PATCH);
 * возвращает сообщение об ошибке или null (валидно).
 */
function templateFieldProblem(patch: {
  slug?: string;
  titleTemplate?: string;
  bodyTemplate?: string;
  channels?: NotificationTemplateRow['channels'];
}): string | null {
  if (patch.slug !== undefined && !TEMPLATE_SLUG_PATTERN.test(patch.slug)) {
    return 'Slug: латиница строчная, цифры, подчёркивание, дефис (1–100 символов)';
  }
  if (patch.titleTemplate !== undefined && (patch.titleTemplate.length < 1 || patch.titleTemplate.length > 200)) {
    return 'Заголовок: от 1 до 200 символов';
  }
  if (patch.bodyTemplate !== undefined && (patch.bodyTemplate.length < 1 || patch.bodyTemplate.length > 5000)) {
    return 'Тело: от 1 до 5000 символов';
  }
  if (patch.channels !== undefined) {
    if (patch.channels.length === 0) return 'Нужен хотя бы один канал';
    if (patch.channels.some((channel) => !(TEMPLATE_CHANNELS as readonly string[]).includes(channel))) {
      return 'Каналы: PUSH, EMAIL или SMS';
    }
    if (new Set(patch.channels).size !== patch.channels.length) return 'Каналы не должны повторяться';
  }
  return null;
}

function findTemplate(id: string): NotificationTemplateRow {
  const row = notificationTemplates.find((item) => item.id === id);
  if (!row) throw new MockNotFoundError(`platform-template:${id}`);
  return row;
}

/** Паритет backend assertNotLastOwner: не понижаем/не деактивируем последнего owner точки. */
function assertNotLastOwner(tenantId: string, action: string): void {
  const owners = users.filter((item) => item.tenantId === tenantId && item.role === 'TENANT_OWNER' && item.isActive);
  if (owners.length <= 1) {
    throw new MockApiError(409, `Нельзя ${action} последнего владельца точки`);
  }
}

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

  /* -------------------------- F-SA4: пользователи -------------------------- */

  /**
   * Mock-паритет GET /platform/users: фильтры tenantId/role/isActive/search
   * (ilike-подстрока по email/name/phone), сортировка createdAt desc, пагинация.
   */
  async listUsers(query: PlatformUserQuery = {}): Promise<PlatformUser[]> {
    await simulateLatency(60);
    let rows = [...users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (query.tenantId) rows = rows.filter((item) => item.tenantId === query.tenantId);
    if (query.role) rows = rows.filter((item) => item.role === query.role);
    if (query.isActive !== undefined) rows = rows.filter((item) => item.isActive === query.isActive);
    if (query.search) {
      const needle = query.search.trim().toLowerCase();
      rows = rows.filter(
        (item) =>
          (item.email ?? '').toLowerCase().includes(needle) ||
          item.name.toLowerCase().includes(needle) ||
          (item.phone ?? '').toLowerCase().includes(needle),
      );
    }
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 100;
    return rows.slice((page - 1) * pageSize, page * pageSize).map((item) => ({ ...item }));
  },

  /**
   * Mock-паритет PATCH /platform/users/:id/role: инварианты backend
   * platform-users.service — 404, 409 self, 422 SUPER_ADMIN, 409 последний owner;
   * аудит user.role_changed (before/after в meta).
   */
  async changeUserRole(id: string, role: PlatformAssignableRole): Promise<PlatformUser> {
    await simulateLatency();
    const target = users.find((item) => item.id === id);
    if (!target) throw new MockNotFoundError(`user:${id}`);
    if (id === ACTOR_ID) throw new MockApiError(409, 'Нельзя менять собственную роль');
    if (target.role === 'SUPER_ADMIN') throw new MockApiError(422, 'Платформенную роль нельзя менять');
    if (target.role === 'TENANT_OWNER' && role !== 'TENANT_OWNER' && target.tenantId) {
      assertNotLastOwner(target.tenantId, 'понижения');
    }
    const before = target.role;
    target.role = role;
    pushAuditLog({
      action: 'user.role_changed',
      targetId: target.id,
      tenantSlug: target.tenantSlug,
      meta: { before: { role: before }, after: { role } },
    });
    return { ...target };
  },

  /** Mock-паритет PATCH /platform/users/:id/status: 404, 409 self-деактивация,
   * 422 SUPER_ADMIN, 409 последний owner; аудит user.deactivated/user.reactivated. */
  async setUserStatus(id: string, isActive: boolean): Promise<PlatformUser> {
    await simulateLatency();
    const target = users.find((item) => item.id === id);
    if (!target) throw new MockNotFoundError(`user:${id}`);
    if (!isActive) {
      if (id === ACTOR_ID) throw new MockApiError(409, 'Нельзя деактивировать себя');
      if (target.role === 'SUPER_ADMIN') throw new MockApiError(422, 'Платформенного администратора нельзя деактивировать');
      if (target.role === 'TENANT_OWNER' && target.tenantId) {
        assertNotLastOwner(target.tenantId, 'деактивации');
      }
    }
    target.isActive = isActive;
    pushAuditLog({
      action: isActive ? 'user.reactivated' : 'user.deactivated',
      targetId: target.id,
      tenantSlug: target.tenantSlug,
      meta: { before: { isActive: !isActive }, after: { isActive } },
    });
    return { ...target };
  },

  /**
   * Mock-паритет POST /platform/tenants/:id/owner: 404 тенант, 409 email
   * (details.field='email', раньше owner-конфликта — как backend), 409 активный
   * owner уже есть; temporaryPassword — когда password не задан; аудит owner.created.
   */
  async createOwner(tenantId: string, request: CreateOwnerRequest): Promise<CreateOwnerResult> {
    await simulateLatency();
    const tenant = tenants.find((item) => item.id === tenantId);
    if (!tenant) throw new MockNotFoundError(`tenant:${tenantId}`);
    if (!isRequired(request.name)) throw new MockApiError(422, 'Укажите имя владельца');
    if (request.name.trim().length > 200) throw new MockApiError(422, 'Имя — не длиннее 200 символов');
    const email = request.email.trim().toLowerCase();
    if (!isEmail(email) || email.length > 200) throw new MockApiError(422, 'Некорректный email');
    if (request.password !== undefined && request.password.length < 8) {
      throw new MockApiError(422, 'Пароль — минимум 8 символов');
    }
    if (users.some((item) => (item.email ?? '').toLowerCase() === email)) {
      throw new MockApiError(409, 'Email уже зарегистрирован', { field: 'email' });
    }
    if (users.some((item) => item.tenantId === tenantId && item.role === 'TENANT_OWNER' && item.isActive)) {
      throw new MockApiError(409, 'У точки уже есть активный владелец');
    }
    const temporaryPassword = request.password ? null : `tmp-${Math.random().toString(36).slice(2, 12)}`;
    const user: PlatformUser = {
      id: `usr-${Date.now().toString(36)}`,
      email,
      phone: null,
      name: request.name.trim(),
      role: 'TENANT_OWNER',
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      tenantName: tenant.name,
      isActive: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    pushAuditLog({
      action: 'owner.created',
      targetId: user.id,
      tenantSlug: tenant.slug,
      meta: { role: 'TENANT_OWNER', email },
    });
    return { user: { ...user }, temporaryPassword };
  },

  /**
   * Mock-паритет POST /platform/staff/invite: 404 тенант, 422 без контакта и по
   * формату (email/phone паритет staffInviteSchema), 409 занятый контакт
   * (details.field); код одноразовый, TTL 7 дней; аудит staff.invited.
   */
  async inviteStaff(request: PlatformStaffInviteRequest): Promise<PlatformStaffInviteResult> {
    await simulateLatency();
    const tenant = tenants.find((item) => item.id === request.tenantId);
    if (!tenant) throw new MockNotFoundError(`tenant:${request.tenantId}`);
    const email = request.email?.trim();
    const phone = request.phone?.trim();
    if (!email && !phone) throw new MockApiError(422, 'Нужен email или телефон');
    if (email && !isEmail(email)) throw new MockApiError(422, 'Некорректный email');
    if (phone && !isInvitePhone(phone)) throw new MockApiError(422, 'Некорректный телефон');
    if (email && users.some((item) => (item.email ?? '').toLowerCase() === email.toLowerCase())) {
      throw new MockApiError(409, 'Email уже зарегистрирован', { field: 'email' });
    }
    if (phone && users.some((item) => item.phone === phone)) {
      throw new MockApiError(409, 'Телефон уже зарегистрирован', { field: 'phone' });
    }
    pushAuditLog({
      action: 'staff.invited',
      targetId: tenant.id,
      tenantSlug: tenant.slug,
      meta: { role: request.role, email: email ?? null, phone: phone ?? null },
    });
    return {
      code: `mock-invite-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`,
      role: request.role,
      expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    };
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

  /** F-SA5: продление подписки (B-SA2) — делегат paymentRepository + аудит subscription.renewed. */
  async renewSubscription(id: string): Promise<TenantSubscription> {
    const subscription = await paymentRepository.renewSubscription(id);
    auditLogs.unshift({
      id: `al-${auditLogs.length + 1}`,
      actorEmail: 'admin@platform.local',
      action: 'subscription.renewed',
      targetType: 'subscription',
      targetId: id,
      tenantSlug: subscription.tenantSlug,
      meta: { renewsAt: subscription.renewsAt },
      createdAt: new Date().toISOString(),
    });
    return subscription;
  },

  /**
   * F-SA5: смена статуса подписки (B-SA2) — делегат paymentRepository
   * (даты не трогает) + аудит subscription.status_changed (from/to).
   * CANCELLED у подписки НЕ отменяет тенант.
   */
  async changeSubscriptionStatus(id: string, status: SubscriptionStatusUpdate): Promise<TenantSubscription> {
    const before = (await paymentRepository.listSubscriptions()).find((item) => item.id === id);
    // from — до мутации: делегат обновляет строку in-place, поле читаем сразу.
    const from = before?.status ?? null;
    const subscription = await paymentRepository.changeSubscriptionStatus(id, status);
    auditLogs.unshift({
      id: `al-${auditLogs.length + 1}`,
      actorEmail: 'admin@platform.local',
      action: 'subscription.status_changed',
      targetType: 'subscription',
      targetId: id,
      tenantSlug: subscription.tenantSlug,
      meta: { from, to: status },
      createdAt: new Date().toISOString(),
    });
    return subscription;
  },

  /* --------------------- F-SA6: настройки платформы --------------------- */

  /** Mock-паритет GET /platform/settings: строки, сортировка по key. */
  async listSettings(): Promise<PlatformSettingRow[]> {
    await simulateLatency(60);
    return [...settings].sort((a, b) => a.key.localeCompare(b.key)).map((row) => ({ ...row }));
  },

  /** Mock-паритет GET /platform/settings/:key: 404 при отсутствии строки. */
  async getSetting(key: string): Promise<PlatformSettingRow> {
    await simulateLatency();
    const row = settings.find((item) => item.key === key);
    if (!row) throw new MockNotFoundError(`platform-setting:${key}`);
    return { ...row };
  },

  /**
   * Mock-паритет PATCH /platform/settings/:key (upsert): неизвестный ключ → 422,
   * значение — по zod-реестру backend (клиент-валидация settingValueProblem);
   * аудит setting.created (новая строка) / setting.updated (before/after).
   */
  async setSetting(key: string, value: unknown): Promise<PlatformSettingRow> {
    await simulateLatency();
    if (!(SETTING_KEYS as readonly string[]).includes(key)) {
      throw new MockApiError(422, `Неизвестный ключ настройки: ${key}`);
    }
    const problem = settingValueProblem(key, value);
    if (problem) throw new MockApiError(422, problem);

    const existing = settings.find((item) => item.key === key);
    // before — до мутации (строка в репозитории мутируется in-place).
    const before = existing ? existing.value : null;
    const updatedAt = new Date().toISOString();
    if (existing) {
      existing.value = value;
      existing.updatedAt = updatedAt;
    } else {
      settings.push({ key, value, updatedAt });
    }
    pushAuditLog({
      action: existing ? 'setting.updated' : 'setting.created',
      targetId: key,
      tenantSlug: null,
      targetType: 'setting',
      meta: { before, after: value },
    });
    return { ...settings.find((item) => item.key === key)! };
  },

  /**
   * Mock-паритет DELETE /platform/settings/:key: 404 при отсутствии;
   * удаление допустимо для любого ключа — потребители деградируют к fallback;
   * аудит setting.deleted (before-значение).
   */
  async deleteSetting(key: string): Promise<{ key: string; deleted: true }> {
    await simulateLatency();
    const removed = settings.find((item) => item.key === key);
    if (!removed) throw new MockNotFoundError(`platform-setting:${key}`);
    settings.splice(settings.indexOf(removed), 1);
    pushAuditLog({
      action: 'setting.deleted',
      targetId: key,
      tenantSlug: null,
      targetType: 'setting',
      meta: { before: removed.value },
    });
    return { key, deleted: true };
  },

  /* ---------------- F-SA8: шаблоны уведомлений платформы ------------------ */

  /** Mock-паритет GET /platform/notification-templates: сид seed.ts, сортировка по slug. */
  async listTemplates(): Promise<NotificationTemplateRow[]> {
    await simulateLatency(60);
    return [...notificationTemplates].sort((a, b) => a.slug.localeCompare(b.slug)).map((row) => ({ ...row }));
  },

  /**
   * Mock-паритет POST /platform/notification-templates: валидация полей
   * (templateCreateSchema → 422), slug уникален (pre-check → 409 с details.field),
   * isActive по умолчанию true; аудит template.created.
   */
  async createTemplate(request: NotificationTemplateCreateRequest): Promise<NotificationTemplateRow> {
    await simulateLatency();
    const problem = templateFieldProblem(request);
    if (problem) throw new MockApiError(422, problem);
    if (notificationTemplates.some((row) => row.slug === request.slug)) {
      throw new MockApiError(409, 'Шаблон с таким slug уже существует', { field: 'slug' });
    }
    const now = new Date().toISOString();
    const row: NotificationTemplateRow = {
      id: `tpl-new-${nextTemplateId++}`,
      slug: request.slug,
      titleTemplate: request.titleTemplate,
      bodyTemplate: request.bodyTemplate,
      channels: [...request.channels],
      isActive: request.isActive ?? true,
      createdAt: now,
      updatedAt: now,
    };
    notificationTemplates.push(row);
    pushAuditLog({
      action: 'template.created',
      targetId: row.id,
      tenantSlug: null,
      targetType: 'template',
      meta: { after: { slug: row.slug, isActive: row.isActive } },
    });
    return { ...row };
  },

  /**
   * Mock-паритет PATCH /platform/notification-templates/:id (partial):
   * валидация заданных полей (422), смена slug на занятый другим шаблоном → 409,
   * updatedAt проставляется явно (триггера нет); аудит template.updated (before/after).
   */
  async updateTemplate(id: string, patch: NotificationTemplateUpdateRequest): Promise<NotificationTemplateRow> {
    await simulateLatency();
    const row = findTemplate(id);
    const problem = templateFieldProblem(patch);
    if (problem) throw new MockApiError(422, problem);
    if (patch.slug !== undefined && patch.slug !== row.slug && notificationTemplates.some((item) => item.id !== id && item.slug === patch.slug)) {
      throw new MockApiError(409, 'Шаблон с таким slug уже существует', { field: 'slug' });
    }
    // before — снимок до мутации (строка в репозитории мутируется in-place).
    const before = { ...row, channels: [...row.channels] };
    if (patch.slug !== undefined) row.slug = patch.slug;
    if (patch.titleTemplate !== undefined) row.titleTemplate = patch.titleTemplate;
    if (patch.bodyTemplate !== undefined) row.bodyTemplate = patch.bodyTemplate;
    if (patch.channels !== undefined) row.channels = [...patch.channels];
    if (patch.isActive !== undefined) row.isActive = patch.isActive;
    row.updatedAt = new Date().toISOString();
    pushAuditLog({
      action: 'template.updated',
      targetId: id,
      tenantSlug: null,
      targetType: 'template',
      meta: {
        before: { slug: before.slug, titleTemplate: before.titleTemplate, isActive: before.isActive },
        after: { slug: row.slug, titleTemplate: row.titleTemplate, isActive: row.isActive },
      },
    });
    return { ...row, channels: [...row.channels] };
  },

  /**
   * Mock-паритет DELETE /platform/notification-templates/:id: жёсткое удаление
   * (404 при отсутствии); потребитель send() деградирует — шаблон пропускается
   * с warn-логом; аудит template.deleted (before).
   */
  async deleteTemplate(id: string): Promise<{ id: string; deleted: true }> {
    await simulateLatency();
    const row = findTemplate(id);
    notificationTemplates.splice(notificationTemplates.indexOf(row), 1);
    pushAuditLog({
      action: 'template.deleted',
      targetId: id,
      tenantSlug: null,
      targetType: 'template',
      meta: { before: { slug: row.slug, titleTemplate: row.titleTemplate } },
    });
    return { id, deleted: true };
  },

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    await simulateLatency(70);
    return [...auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
};