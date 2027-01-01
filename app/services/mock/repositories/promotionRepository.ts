/**
 * Mock-репозиторий промокодов: публичная проверка (quote).
 * Ставки — из единого PROMO_RATES (cart-store и orderRepository используют
 * тот же источник), поэтому mock-скидка совпадает с расчётом заказа в моке.
 * Невалидный код → MockApiError 422 с русским сообщением (паритет backend
 * promotions.service: «Промокод недействителен»).
 */

import { PROMO_RATES } from '../../../stores/cart';
import { percentOf } from '../../../utils/money';
import { MockApiError, simulateLatency } from '../mockMode';
import type { PromoValidation, PromoValidationInput } from '../../../types/domains/promotions';

/** Стабильные mock-идентификаторы (UUID-подобные строки контракта). */
const MOCK_PROMOTION_ID = '00000000-0000-4000-8000-000000000010';
const MOCK_PROMO_CODE_ID = '00000000-0000-4000-8000-000000000011';

export const promotionRepository = {
  async validate(input: PromoValidationInput): Promise<PromoValidation> {
    await simulateLatency(80);
    const code = input.code.trim().toUpperCase();
    const rate = PROMO_RATES[code];
    if (rate === undefined) {
      throw new MockApiError(422, 'Промокод недействителен');
    }
    const subtotal = Math.max(0, Math.trunc(input.subtotalKopecks));
    return {
      valid: true,
      code,
      promotionId: MOCK_PROMOTION_ID,
      promoCodeId: MOCK_PROMO_CODE_ID,
      type: 'PERCENT',
      discountKopecks: percentOf(subtotal, rate),
    };
  },
};
