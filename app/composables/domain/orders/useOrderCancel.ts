/**
 * R1.5b: отмена заказа клиентом — тонкая обвязка над store/orders.
 * Правила показа кнопки и текст ошибок живут в utils/order-cancel (чистые).
 */
import { useOrdersStore } from '../../../stores/domain/orders';
import { useUiStore } from '../../../stores/ui';
import { canCancelByCustomer, type CancelCheckOptions } from '../../../utils/order-cancel';
import type { Order } from '../../../types/domains/orders';

function errorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null) {
    return (error as { status?: number }).status;
  }
  return undefined;
}

export function useOrderCancel() {
  const store = useOrdersStore();
  const ui = useUiStore();

  function canCancel(order: Order | null, opts?: CancelCheckOptions): boolean {
    return order !== null && canCancelByCustomer(order, opts);
  }

  async function cancel(
    tenantSlug: string,
    order: Order,
    reason: string,
    opts: { guestToken?: string } = {},
  ): Promise<Order> {
    const updated = await store.cancelByCustomer(tenantSlug, order.id, reason, {
      version: order.version,
      guestToken: opts.guestToken,
    });
    ui.addToast(`Заказ №${updated.number} отменён`, 'success');
    return updated;
  }

  function message(error: unknown): string {
    const status = errorStatus(error);
    if (status === 409) return 'Отмена недоступна: окно истекло или заказ уже изменён';
    if (status === 422) return 'Укажите причину отмены (1–200 символов)';
    if (status === 404) return 'Заказ не найден';
    return error instanceof Error ? error.message : 'Не удалось отменить заказ';
  }

  return { canCancel, cancel, message };
}
