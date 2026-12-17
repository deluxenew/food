import type { ID, ISODateTime } from '../common';

export type CourierStatus = 'free' | 'busy' | 'offline';

export interface Courier {
  id: ID;
  tenantSlug: ID;
  name: string;
  phone: string | null;
  status: CourierStatus;
  activeOrders: number;
  /** Отображаемый рейтинг 0.0–5.0 (override владельца либо AVG оценок); null — не оценён. */
  rating: number | null;
  /** Число оценок клиентов. */
  ratingCount: number;
  /** Ручная коррекция владельца (0.0–5.0); null — рейтинг авто по оценкам. */
  ratingOverride: number | null;
}

/**
 * Зеркалит backend-цепочку WAITING → ASSIGNED → PICKED_UP → DELIVERING → DELIVERED
 * (+ CANCELLED): сжатая модель ломала реальный режим — «Дальше» с WAITING
 * отправляло PICKED_UP (422), а из PICKED_UP — DELIVERED (тоже 422).
 */
export type DeliveryAssignmentStatus =
  | 'waiting'
  | 'assigned'
  | 'picked_up'
  | 'delivering'
  | 'delivered'
  | 'failed';

export interface DeliveryAssignment {
  id: ID;
  orderId: ID;
  orderNumber: number;
  courierId: ID;
  courierName: string;
  address: string;
  status: DeliveryAssignmentStatus;
  etaMinutes: number | null;
  updatedAt: ISODateTime;
}