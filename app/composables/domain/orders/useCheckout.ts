/** Оформление заказа: валидация формы → создание заказа. */

import { toValue, type MaybeRefOrGetter } from 'vue';
import { useCartStore } from '../../../stores/cart';
import { useOrdersStore } from '../../../stores/domain/orders';
import { useTableStore } from '../../../stores/table';
import { useTenantStore } from '../../../stores/tenant';
import { promotionsApi } from '../../../services/api/endpoints/promotions';
import { isPhone, isRequired } from '../../../utils/validators';
import { safeUUID } from '../../../utils/uuid';
import { formatMoney, toCents } from '../../../utils/money';
import type { DeliveryZone } from '../../../types/domains/tenant';
import type { CartItem, CheckoutRequest, Order } from '../../../types/domains/orders';

export interface CheckoutFormValues {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  promoCode: string;
  paymentMethodId: string;
  note: string;
  /** Предзаказ ко времени (ISO-8601 UTC); null/undefined — «как можно скорее». */
  scheduledAt?: string | null;
  /** Координаты адреса из геоподсказки; null — адрес только текстом. */
  deliveryLat?: number | null;
  deliveryLon?: number | null;
}

export interface CheckoutValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CheckoutFormValues, string>>;
}

/** Чистая валидация (тестируема). */
export function validateCheckout(channel: 'pickup' | 'delivery', values: CheckoutFormValues): CheckoutValidationResult {
  const errors: CheckoutValidationResult['errors'] = {};
  if (!isRequired(values.customerName)) {
    errors.customerName = 'Укажите имя';
  }
  if (!isRequired(values.customerPhone) || !isPhone(values.customerPhone)) {
    errors.customerPhone = 'Укажите корректный телефон';
  }
  if (channel === 'delivery' && !isRequired(values.deliveryAddress)) {
    errors.deliveryAddress = 'Укажите адрес доставки';
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/**
 * Сигнатура состава корзины: меняется при изменении позиций/модификаторов.
 * По ней useCheckout решает, сбрасывать ли Idempotency-Key.
 */
export function checkoutSignature(items: CartItem[]): string {
  return JSON.stringify(
    items.map((item) => [
      item.productId,
      item.quantity,
      item.unitPrice,
      item.modifiers.map((modifier) => modifier.optionId),
    ]),
  );
}

/**
 * N9-5: целостность позиций корзины перед отправкой. Модификатор без
 * modifierId/optionId (повреждённые persisted-данные) блокирует заказ —
 * заказ НЕ отправляется, пользователь видит понятную ошибку.
 */
export type CartIntegrityResult = { ok: true } | { ok: false; error: string };

export function validateCartIntegrity(items: CartItem[]): CartIntegrityResult {
  for (const item of items) {
    for (const modifier of item.modifiers) {
      if (!modifier.modifierId || !modifier.optionId) {
        return { ok: false, error: `Позиция «${item.name}» повреждена — удалите и добавьте заново` };
      }
    }
  }
  return { ok: true };
}

/**
 * F1: предпроверка минимальной суммы доставки до POST — корзина ниже
 * минимума всех зон тенанта заведомо не пройдёт backend. Возвращает
 * сообщение ошибки или null (самовывоз/нет зон/сумма достаточна).
 */
export function minOrderError(
  subtotalCents: number,
  discountCents: number,
  zones: readonly DeliveryZone[],
  channel: 'pickup' | 'delivery',
): string | null {
  if (channel !== 'delivery' || zones.length === 0) return null;
  const min = zones.reduce((acc, zone) => Math.min(acc, zone.minOrderAmount), Number.POSITIVE_INFINITY);
  if (!Number.isFinite(min) || min <= 0) return null;
  const payable = Math.max(0, subtotalCents - discountCents);
  if (payable >= min) return null;
  return `Минимальная сумма доставки — ${formatMoney(min)}`;
}

/**
 * F1: текст ошибки оформления. Backend 422 несёт details {minOrder, subtotal}
 * (строки рублей) — показываем понятную сумму; иначе сообщение ошибки.
 */
export function checkoutErrorText(error: unknown, channel: 'pickup' | 'delivery'): string {
  const details = typeof error === 'object' && error !== null ? (error as { details?: unknown }).details : undefined;
  if (details && typeof details === 'object') {
    const minOrder = (details as { minOrder?: unknown }).minOrder;
    if (typeof minOrder === 'string' && minOrder.trim() !== '') {
      const cents = toCents(minOrder);
      if (cents > 0) {
        const label = channel === 'delivery' ? 'доставки' : 'заказа';
        return `Минимальная сумма ${label} — ${formatMoney(cents)}`;
      }
    }
  }
  return error instanceof Error && error.message
    ? error.message
    : readMessage(error) ?? 'Не удалось оформить заказ';
}

/** ApiError — plain-object {code,message,...} (не экземпляр Error): читаем message. */
function readMessage(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) return null;
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' && message ? message : null;
}

/** @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова. */
export function useCheckout(tenantSlug: MaybeRefOrGetter<string>) {
  const cart = useCartStore();
  const orders = useOrdersStore();
  const table = useTableStore();
  const tenant = useTenantStore();

  // Idempotency-Key одной попытки оформления: генерируется на первом submit,
  // переиспользуется при повторных submit с НЕИЗМЕНЁННОЙ корзиной (сетевой
  // ретрай не создаст дубль). Сбрасывается после успеха или смены состава.
  let idempotencyKey: string | null = null;
  let lastSignature: string | null = null;

  async function submit(values: CheckoutFormValues): Promise<{ order: Order | null; errors: CheckoutValidationResult['errors']; error?: string }> {
    if (cart.isEmpty) {
      return { order: null, errors: {} };
    }
    const validation = validateCheckout(cart.channel, values);
    if (!validation.valid) {
      return { order: null, errors: validation.errors };
    }
    // N9-5: повреждённые позиции блокируют отправку (без тихого дропа).
    const integrity = validateCartIntegrity(cart.items);
    if (!integrity.ok) {
      return { order: null, errors: {}, error: integrity.error };
    }
    // Промокод: проверяем через единый API-слой (real backend или mock).
    // Успех → фиксируем серверную скидку в корзине; 422/сеть → заказ не
    // отправляем, показываем русское сообщение (как и backend при POST /orders).
    const promoInput = values.promoCode.trim();
    if (promoInput) {
      try {
        const quote = await promotionsApi.validate(toValue(tenantSlug), {
          code: promoInput,
          subtotalKopecks: cart.subtotal,
          // Клиент знает доставку только если она была рассчитана в корзине;
          // обычно 0 — backend пересчитает сам, это значение для quote.
          deliveryFeeKopecks: cart.channel === 'delivery' ? cart.deliveryFee : 0,
        });
        cart.applyPromoQuote(quote);
      } catch (error) {
        cart.clearPromo();
        return { order: null, errors: {}, error: checkoutErrorText(error, cart.channel) };
      }
    }
    // Пустое поле НЕ сбрасывает cart.promoCode: промокод мог быть восстановлен
    // из persistence, а поле формы при этом стартует пустым (старое поведение
    // applyPromoCode: отсутствие ввода не меняет состояние корзины).
    // F1: предпроверка минимальной суммы доставки — не тратим POST на заведомый 422.
    const minOrder = minOrderError(cart.subtotal, cart.discount, tenant.current?.deliveryZones ?? [], cart.channel);
    if (minOrder) {
      return { order: null, errors: {}, error: minOrder };
    }
    const signature = checkoutSignature(cart.items);
    if (!idempotencyKey || lastSignature !== signature) {
      idempotencyKey = safeUUID();
      lastSignature = signature;
    }
    const request: CheckoutRequest = {
      channel: cart.channel,
      customerName: values.customerName,
      customerPhone: values.customerPhone,
      deliveryAddress: cart.channel === 'delivery' ? values.deliveryAddress : undefined,
      promoCode: cart.promoCode ?? undefined,
      paymentMethodId: values.paymentMethodId || undefined,
      note: values.note || undefined,
      // Предзаказ ко времени: ISO-8601 UTC или отсутствие поля (= сейчас).
      scheduledAt: values.scheduledAt || undefined,
      // Координаты доставки из геоподсказки (только для канала delivery).
      deliveryLat: cart.channel === 'delivery' && values.deliveryLat != null ? values.deliveryLat : undefined,
      deliveryLon: cart.channel === 'delivery' && values.deliveryLon != null ? values.deliveryLon : undefined,
      // QR-контекст стола: если гость пришёл по QR — заказ привязан к столу.
      tableId: table.tableId ?? undefined,
      tableLabel: table.label ?? undefined,
    };
    let order: Order | null;
    try {
      order = await orders.create(toValue(tenantSlug), [...cart.items], request, idempotencyKey);
    } catch (error) {
      // F1: 422/409/сеть показываются в форме, а не глотаются молча.
      return { order: null, errors: {}, error: checkoutErrorText(error, cart.channel) };
    }
    if (order) {
      // Успех: следующий заказ получает новый ключ.
      idempotencyKey = null;
      lastSignature = null;
    }
    // ВАЖНО: корзина НЕ очищается здесь. Очистка внутри submit синхронно
    // размонтирует CheckoutForm (v-else в cart.vue) до выполнения
    // emit('submitted') в continuation await — редирект теряется.
    // Очисткой управляет вызывающая сторона после emit.
    return { order, errors: {} };
  }

  return { submit, validate: validateCheckout };
}