/**
 * Типы realtime-событий (socket.io). Контракт backend: docs/realtime.md.
 * Имена сокетов — с двоеточиями (order:created), eventType outbox — с точками.
 */

import type { ID } from './common';

/** Namespace-скоуп сокета: витрина /client, персонал /staff, платформа /platform. */
export type RealtimeScope = 'client' | 'staff' | 'platform';

/** Статус подключения скоупа (в realtime-сторе). */
export type RealtimeStatus = 'idle' | 'connecting' | 'connected' | 'error';

/** Все live-пayload'ы несут sequence (sequence строки outbox) — курсор sync:resume. */
export interface RealtimePayloadBase {
  sequence: number;
}

// — /staff: полный payload (персонал видит всё по точке) —

/** order.created (staff). */
export interface OrderCreatedPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  customerId: ID | null;
  totalKopecks: number;
  orderType: string;
}

/** order.status_changed (staff). */
export interface OrderStatusChangedPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  from: string;
  to: string;
}

/** order.cancelled (staff). */
export interface OrderCancelledPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  reason: string | null;
}

/** payment.paid (staff). */
export interface PaymentPaidPayload extends RealtimePayloadBase {
  paymentId: ID;
  providerPaymentId: string;
  orderId: ID;
}

/** Позиция очереди (источник fan-out queue.updated). */
export interface QueuePosition {
  orderId: ID;
  position: number;
  eta: number;
}

/** queue.updated (staff). */
export interface QueueUpdatedPayload extends RealtimePayloadBase {
  v: number;
  tenantId: ID;
  positions: QueuePosition[];
}

// — /client: whitelist-проекция (без customerId и служебных полей) —

/** order:created (client-проекция; total — строка рублей). */
export interface ClientOrderCreatedPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  orderType: string | null;
  status: string;
  total: string | null;
}

/** order:status_changed (client-проекция). */
export interface ClientOrderStatusChangedPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  from: string | null;
  to: string | null;
}

/** order:cancelled (client-проекция). */
export interface ClientOrderCancelledPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
  reason: string | null;
}

/** order:ready (client-проекция queue.order_ready). */
export interface ClientOrderReadyPayload extends RealtimePayloadBase {
  orderId: ID;
  orderNumber: number;
}

/** payment:paid (client-проекция). */
export interface ClientPaymentPaidPayload extends RealtimePayloadBase {
  orderId: ID;
  status: 'PAID';
}

/** order:queue_position (client; fan-out из queue.updated). */
export interface ClientQueuePositionPayload extends RealtimePayloadBase {
  orderId: ID;
  position: number;
  eta: number;
}

// — /platform: глобальные события (tenant.*, subscription.*) —

/** Глобальное событие платформы: поля зависят от eventType. */
export interface PlatformEventPayload extends RealtimePayloadBase {
  [key: string]: unknown;
}

/** Строка ответа sync:events (resync после реконнекта). */
export interface SyncEventRow {
  sequence: number;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

/** Ответ sync:events. */
export interface SyncEventsPayload {
  events: SyncEventRow[];
}