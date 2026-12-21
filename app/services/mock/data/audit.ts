/**
 * Mock-журнал аудита платформенной зоны.
 * F-SA7: вынесен из platformRepository — общий между репозиториями
 * (platformRepository: listAuditLogs и мутации; adRepository: campaign.deleted).
 * План B-SA6 будет дальше развивать модуль (фильтры/пагинация) — см.
 * docs/super-admin-cabinet-plan.md.
 */

import type { AuditAction, AuditLogEntry } from '../../../types/domains/platform';

/** Актёр мутаций в mock-зоне — залогиненный платформенный админ (admin@ → platform_admin). */
export const AUDIT_ACTOR_EMAIL = 'admin@example.local';

/** Сид public.audit_logs — исторические записи (актуальные добавляются pushAuditLog). */
export const auditLogs: AuditLogEntry[] = [
  { id: 'al-1', actorEmail: 'admin@platform.local', action: 'tenant.created', targetType: 'tenant', targetId: 'tn-2', tenantSlug: 'costroma-grill', meta: null, createdAt: '2026-10-15T09:05:00.000Z' },
  { id: 'al-2', actorEmail: 'admin@platform.local', action: 'plan.changed', targetType: 'subscription', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: { from: 'BASIC', to: 'BUSINESS' }, createdAt: '2026-11-02T12:30:00.000Z' },
  { id: 'al-3', actorEmail: 'help@demo-shaurma.local', action: 'settings.updated', targetType: 'tenant_settings', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: { field: 'hours' }, createdAt: '2026-11-20T18:00:00.000Z' },
  { id: 'al-4', actorEmail: 'admin@platform.local', action: 'campaign.created', targetType: 'campaign', targetId: 'camp-3', tenantSlug: 'demo-shaurma', meta: { slot: 'promo_teaser' }, createdAt: '2026-12-08T10:15:00.000Z' },
  { id: 'al-5', actorEmail: 'admin@platform.local', action: 'tenant.suspended', targetType: 'tenant', targetId: 'tn-1', tenantSlug: 'demo-shaurma', meta: null, createdAt: '2026-12-09T08:00:00.000Z' },
];

/** Новая запись аудита (самая свежая — первой); targetType по умолчанию — 'user'. */
export function pushAuditLog(entry: {
  action: AuditAction;
  targetId: string | null;
  tenantSlug: string | null;
  meta: Record<string, unknown> | null;
  /** objectType записи (B-SA3: 'setting'; B-SA4: 'campaign'); по умолчанию — 'user'. */
  targetType?: string;
}): void {
  auditLogs.unshift({
    id: `al-${auditLogs.length + 1}`,
    actorEmail: AUDIT_ACTOR_EMAIL,
    action: entry.action,
    targetType: entry.targetType ?? 'user',
    targetId: entry.targetId,
    tenantSlug: entry.tenantSlug,
    meta: entry.meta,
    createdAt: new Date().toISOString(),
  });
}