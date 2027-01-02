import type { GeoPolygon, ID, ISODateTime, MoneyCents } from '../common';

export type CourierStatus = 'free' | 'busy' | 'offline';

/** K1: статус допуска (backend enum `courier_approval`). */
export type CourierApproval = 'pending' | 'approved' | 'rejected' | 'blocked';

/** K1: способ передвижения (backend enum `transport_type`). */
export type CourierTransport = 'foot' | 'bicycle' | 'car';

/** K1: решения владельца по допуску (backend CourierDecisionAction). */
export type CourierDecisionAction = 'approve' | 'reject' | 'block' | 'unblock';

/** K1: элемент карты рабочих зон (компонент CourierZonesMap). */
export interface ZonePolygonEntry {
  id: ID;
  name: string;
  polygon: GeoPolygon;
}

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
  /** K1: статус допуска (заявка → решение владельца). */
  approval: CourierApproval;
  /** K1: способ передвижения (оценка ETA — K2+). */
  transportType: CourierTransport;
  /** K1: флаг готовности (read-only до K2 presence/watchdog). */
  workReady: boolean;
  /** K1: рабочая зона (GeoJSON Polygon); null — не задана. */
  workZone: GeoPolygon | null;
  /** K1: когда зона последний раз сохранялась. */
  zoneUpdatedAt: ISODateTime | null;
  /** K1: последняя причина решения (отказ или блокировка); null — нечего показывать. */
  blockedReason: string | null;
  /** K1: когда курьер одобрен; null — ещё не одобрен. */
  approvedAt: ISODateTime | null;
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

/* --------------------------- R1.1b: кабинет курьера --------------------------- */

/** Статус задачи курьера — зеркало backend-цепочки (lowercase на фронте). */
export type CourierTaskStatus = 'waiting' | 'assigned' | 'picked_up' | 'delivering' | 'delivered' | 'cancelled';

export interface CourierTaskHistoryEntry {
  status: CourierTaskStatus;
  at: ISODateTime;
}

/** Задание доставки в кабинете курьера (GET /courier/delivery). */
export interface CourierTask {
  deliveryId: ID;
  orderId: ID;
  status: CourierTaskStatus;
  customerName: string | null;
  customerPhone: string | null;
  addressText: string | null;
  lat: number | null;
  lon: number | null;
  /** Сумма заказа, копейки. */
  amount: MoneyCents;
  /** Тариф доставки, копейки. */
  tariff: MoneyCents;
  createdAt: ISODateTime;
  /** Только в детали (GET /courier/delivery/:id). */
  history?: CourierTaskHistoryEntry[];
}

/** R1.1c: последняя живая позиция курьера по заказу. */
export interface CourierLocation {
  orderId: ID;
  lat: number;
  lon: number;
  recordedAt: ISODateTime;
}

/** Заработок курьера за период (GET /courier/earnings); деньги — копейки. */
export interface CourierEarnings {
  deliveriesCount: number;
  totalTariff: MoneyCents;
  totalTips: MoneyCents;
  total: MoneyCents;
  period: { from: string; to: string };
}