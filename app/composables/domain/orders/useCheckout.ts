/** Оформление заказа: валидация формы → создание заказа. */

import { toValue, type MaybeRefOrGetter } from 'vue';
import { useCartStore } from '../../../stores/cart';
import { useOrdersStore } from '../../../stores/domain/orders';
import { isPhone, isRequired } from '../../../utils/validators';
import { safeUUID } from '../../../utils/uuid';
import type { CartItem, CheckoutRequest, Order } from '../../../types/domains/orders';

export interface CheckoutFormValues {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  promoCode: string;
  paymentMethodId: string;
  note: string;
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

/** @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова. */
export function useCheckout(tenantSlug: MaybeRefOrGetter<string>) {
  const cart = useCartStore();
  const orders = useOrdersStore();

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
    if (values.promoCode) {
      cart.applyPromoCode(values.promoCode);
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
    };
    const order = await orders.create(toValue(tenantSlug), [...cart.items], request, idempotencyKey);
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