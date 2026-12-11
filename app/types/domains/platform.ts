import type { ID, ISODateTime } from '../common';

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