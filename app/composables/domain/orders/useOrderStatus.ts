/** Метаданные статусов заказов + переходы. */

import { toValue, type MaybeRefOrGetter } from 'vue';
import { useOrdersStore } from '../../../stores/domain/orders';
import type { OrderStatus } from '../../../types/domains/orders';
import type { BadgeTone } from '../../../types/common';

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; tone: BadgeTone }> = {
  created: { label: 'Создан', tone: 'neutral' },
  accepted: { label: 'Принят', tone: 'info' },
  cooking: { label: 'Готовится', tone: 'warning' },
  ready: { label: 'Готов', tone: 'success' },
  delivering: { label: 'В доставке', tone: 'info' },
  completed: { label: 'Завершён', tone: 'success' },
  cancelled: { label: 'Отменён', tone: 'danger' },
};

export const ORDER_STATUS_FLOW: readonly OrderStatus[] = [
  'created',
  'accepted',
  'cooking',
  'ready',
  'delivering',
  'completed',
];

/**
 * N10: нормализация статуса из realtime-проекций.
 * Backend-проекция order:status_changed шлёт `to` из pgEnum order_status —
 * UPPERCASE ('READY', 'CONFIRMED', ...); фронтенд-формат — lowercase.
 * Принимаем ОБА регистра; backend CONFIRMED маппится в 'accepted'
 * (см. ORDER_STATUS_MAP в services/api/mappers.ts). Неизвестный статус → null.
 * DELIVERED/SERVED в контракте backend отсутствуют — не принимаются.
 */
const FRONTEND_STATUSES: ReadonlySet<string> = new Set(Object.keys(ORDER_STATUS_META));

export function normalizeOrderStatus(status: string | null): OrderStatus | null {
  if (status === null) return null;
  const lower = status.trim().toLowerCase();
  if (lower === 'confirmed') return 'accepted';
  return FRONTEND_STATUSES.has(lower) ? (lower as OrderStatus) : null;
}

/** Терминальные статусы, после которых позиция в очереди не имеет смысла. */
const QUEUE_DONE_STATUSES: ReadonlySet<OrderStatus> = new Set(['ready', 'completed', 'cancelled']);

/** Терминальный ли статус (lowercase/uppercase — оба регистра). */
export function isQueueDoneStatus(status: string | null): boolean {
  const normalized = normalizeOrderStatus(status);
  return normalized !== null && QUEUE_DONE_STATUSES.has(normalized);
}

/** Статус 'ready' (оба регистра) — для тоста «заказ готов». */
export function isReadyStatus(status: string | null): boolean {
  return normalizeOrderStatus(status) === 'ready';
}

/**
 * F6: блок оценки предлагается только ПОСЛЕ завершения заказа (канал —
 * доставка). Раньше он показывался уже на статусе «В доставке», до
 * завершения заказа — оценка за ещё не доставленный заказ.
 */
export function canRateOrder(order: { channel: string; status: OrderStatus } | null | undefined): boolean {
  return order != null && order.channel === 'delivery' && order.status === 'completed';
}

/**
 * Отзыв о заказе (POST /tenant/reviews — лента отзывов точки) доступен
 * ЛЮБОМУ завершённому заказу, в отличие от canRateOrder: рейтинг курьера
 * backend принимает только для доставленных заказов.
 */
export function canReviewOrder(order: { status: OrderStatus } | null | undefined): boolean {
  return order != null && order.status === 'completed';
}

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useOrderStatus(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useOrdersStore();

  /** Строго заказ по id: current берём только если это он же (не чужой заказ). */
  function findOrder(id: string) {
    return store.orders.find((entry) => entry.id === id) ?? (store.current?.id === id ? store.current : null);
  }

  async function advance(id: string): Promise<void> {
    const order = findOrder(id);
    // Заказ не найден — no-op, current не трогаем (чужой статус/version не уйдёт).
    if (!order) return;
    const currentIndex = ORDER_STATUS_FLOW.indexOf(order.status);
    if (currentIndex < 0 || currentIndex >= ORDER_STATUS_FLOW.length - 1) return;
    const next = ORDER_STATUS_FLOW[currentIndex + 1]!;
    await store.updateStatus(toValue(tenantSlug), id, next, order.version);
  }

  async function cancel(id: string): Promise<void> {
    const order = findOrder(id);
    if (!order) return;
    await store.updateStatus(toValue(tenantSlug), id, 'cancelled', order.version);
  }

  return { meta: ORDER_STATUS_META, advance, cancel };
}
