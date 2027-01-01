import { describe, expect, it, vi } from 'vitest';
import { promotionsApi } from '../../../app/services/api/endpoints/promotions';

/**
 * Mock-ветка promotionsApi.validate (NUXT_PUBLIC_ENABLE_MOCKS=true, unit/e2e):
 * известный SHAWARMA10 считается по тому же PROMO_RATES, что cart-store и
 * orderRepository; неизвестный код → MockApiError 422 с русским сообщением.
 */

vi.mock('../../../app/services/mock/mockMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../app/services/mock/mockMode')>();
  return { ...actual, isMockMode: () => true };
});

describe('promotionsApi.validate — mock-режим', () => {
  it('SHAWARMA10 (регистр не важен) → PERCENT 10 и скидка от subtotal', async () => {
    const result = await promotionsApi.validate('demo-shaurma', {
      code: 'shawarma10',
      subtotalKopecks: 50_000,
      deliveryFeeKopecks: 0,
    });

    expect(result.valid).toBe(true);
    expect(result.code).toBe('SHAWARMA10');
    expect(result.type).toBe('PERCENT');
    expect(result.discountKopecks).toBe(5_000);
    expect(result.promotionId).toBeTruthy();
    expect(result.promoCodeId).toBeTruthy();
  });

  it('subtotal 100 ₽ → скидка 10 ₽ (округление до копеек)', async () => {
    const result = await promotionsApi.validate('demo-shaurma', {
      code: 'SHAWARMA10',
      subtotalKopecks: 10_000,
      deliveryFeeKopecks: 0,
    });
    expect(result.discountKopecks).toBe(1_000);
  });

  it('неизвестный промокод → 422 и русское сообщение (как backend)', async () => {
    await expect(
      promotionsApi.validate('demo-shaurma', {
        code: 'NOPE',
        subtotalKopecks: 10_000,
        deliveryFeeKopecks: 0,
      }),
    ).rejects.toMatchObject({
      status: 422,
      message: 'Промокод недействителен',
    });
  });
});
