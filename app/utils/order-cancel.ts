/**
 * R1.5b: чистые правила отмены заказа клиентом (зеркало backend R1.5a).
 * Backend — источник истины; здесь правила нужны для UI (показ кнопки) и mock.
 */
import type { Order, OrderStatus } from '../types/domains/orders';

/** Окно по умолчанию — tenant_settings.cancel_settings.cancelWindowMin (backend). */
export const CANCEL_WINDOW_MIN = 5;
export const CANCEL_REASON_MAX = 200;
/** Frontend `accepted` == backend CONFIRMED (см. mappers.ORDER_STATUS_MAP). */
export const CANCELLABLE_STATUSES: readonly OrderStatus[] = ['created', 'accepted'];

export interface CancelCheckOptions {
  /** Окно в минутах (из настроек тенанта; по умолчанию 5). */
  windowMin?: number;
  now?: Date;
}

/** Статус и время создания попадают в окно отмены. */
export function canCancelByCustomer(order: Order, opts: CancelCheckOptions = {}): boolean {
  if (!CANCELLABLE_STATUSES.includes(order.status)) return false;
  const createdAt = new Date(order.createdAt).getTime();
  if (!Number.isFinite(createdAt)) return false;
  const now = (opts.now ?? new Date()).getTime();
  const windowMin = opts.windowMin ?? CANCEL_WINDOW_MIN;
  return now >= createdAt && now - createdAt <= windowMin * 60_000;
}

/** Причина 1–200; version (если задан) должен совпадать с текущей. */
export function cancelInputError(reason: string, version?: number, currentVersion?: number): string | null {
  const trimmed = reason.trim();
  if (trimmed.length < 1 || reason.length > CANCEL_REASON_MAX) {
    return `Причина отмены: 1–${CANCEL_REASON_MAX} символов`;
  }
  if (version !== undefined && currentVersion !== undefined && version !== currentVersion) {
    return 'Заказ уже изменён — обновите страницу';
  }
  return null;
}
