import type { ID, ISODateTime } from '../common';
import type { SubscriptionPlanId } from './payments';

export type AuditAction =
  | 'tenant.created'
  | 'tenant.updated'
  | 'tenant.suspended'
  | 'plan.changed'
  | 'user.invited'
  | 'settings.updated'
  | 'campaign.created';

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