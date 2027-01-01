/**
 * Promotions API: публичная проверка промокода в корзине/checkout.
 *
 * Real: POST /tenant/promotions/validate — tenant определяется заголовком
 * X-Tenant-Slug, который http-слой ставит из tenantSlug/куки (вручную
 * заголовок здесь не добавляем). Успех — конверт {data}, ошибка — 422
 * {error:{message}}; apiFetch нормализует её в Error с русским message.
 *
 * Mock: promotionRepository (ставки PROMO_RATES, паритет cart/order).
 */

import { apiFetch } from '../http';
import { mapPromoValidation } from '../mappers';
import type { BackendPromoValidationResponse } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { promotionRepository } from '../../mock/repositories/promotionRepository';
import type { PromoValidation, PromoValidationInput } from '../../../types/domains/promotions';

export const promotionsApi = {
  /** Quote промокода: скидка в копейках или ошибка (422 — промокод недействителен). */
  async validate(tenantSlug: string, input: PromoValidationInput): Promise<PromoValidation> {
    if (isMockMode()) return promotionRepository.validate(input);
    const row = await apiFetch<BackendPromoValidationResponse>('/tenant/promotions/validate', {
      tenantSlug,
      method: 'POST',
      body: {
        code: input.code,
        subtotalKopecks: input.subtotalKopecks,
        deliveryFeeKopecks: input.deliveryFeeKopecks,
      },
    });
    return mapPromoValidation(row);
  },
};
