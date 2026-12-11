import type { ID, ISODateTime } from '../common';

export type NotificationType = 'order' | 'promo' | 'system';

export interface AppNotification {
  id: ID;
  tenantSlug: ID | null;
  title: string;
  body: string;
  type: NotificationType;
  read: boolean;
  createdAt: ISODateTime;
}