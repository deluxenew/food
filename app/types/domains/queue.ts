import type { ID, ISODateTime } from '../common';

export type KitchenStation = 'grill' | 'cold' | 'cashier' | 'delivery';

export type QueueItemStatus = 'waiting' | 'preparing' | 'ready' | 'served';

export interface QueueItem {
  id: ID;
  tenantSlug: ID;
  /** Id заказа (real backend маршрутизирует advance/complete по нему). */
  orderId?: ID;
  orderNumber: number;
  station: KitchenStation;
  status: QueueItemStatus;
  customerName: string | null;
  itemsSummary: string;
  note: string | null;
  placedAt: ISODateTime;
  readyAt: ISODateTime | null;
}