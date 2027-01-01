/**
 * Промокоды и акции (публичная проверка в корзине).
 * Контракт backend: POST /tenant/promotions/validate.
 * Денежные поля — целые копейки (в отличие от строк-рублей в ответах заказов).
 */

export type PromoDiscountType = 'PERCENT' | 'FIXED' | 'FREE_DELIVERY';

/** Тело запроса validate (суммы корзины, копейки). */
export interface PromoValidationInput {
  code: string;
  subtotalKopecks: number;
  deliveryFeeKopecks: number;
}

/**
 * Успешный результат проверки промокода. Backend возвращает его в конверте
 * {data}; apiFetch конверт разворачивает, а невалидный код приходит как
 * 422 {error:{message}} — он пробрасывается исключением.
 */
export interface PromoValidation {
  valid: true;
  /** Канонический (нормализованный backend'ом) код. */
  code: string;
  promotionId: string;
  promoCodeId: string;
  type: PromoDiscountType;
  /** Итоговая скидка в копейках (для FREE_DELIVERY — стоимость доставки). */
  discountKopecks: number;
}
