/** Оформление заказа: валидация формы → создание заказа. */

import { useCartStore } from '../../../stores/cart';
import { useOrdersStore } from '../../../stores/domain/orders';
import { isPhone, isRequired } from '../../../utils/validators';
import type { CheckoutRequest, Order } from '../../../types/domains/orders';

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

export function useCheckout(tenantSlug: string) {
  const cart = useCartStore();
  const orders = useOrdersStore();

  async function submit(values: CheckoutFormValues): Promise<{ order: Order | null; errors: CheckoutValidationResult['errors'] }> {
    if (cart.isEmpty) {
      return { order: null, errors: {} };
    }
    const validation = validateCheckout(cart.channel, values);
    if (!validation.valid) {
      return { order: null, errors: validation.errors };
    }
    if (values.promoCode) {
      cart.applyPromoCode(values.promoCode);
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
    const order = await orders.create(tenantSlug, [...cart.items], request);
    // ВАЖНО: корзина НЕ очищается здесь. Очистка внутри submit синхронно
    // размонтирует CheckoutForm (v-else в cart.vue) до выполнения
    // emit('submitted') в continuation await — редирект теряется.
    // Очисткой управляет вызывающая сторона после emit.
    return { order, errors: {} };
  }

  return { submit, validate: validateCheckout };
}