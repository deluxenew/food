import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promotionsApi } from '../../../app/services/api/endpoints/promotions';
import type { BackendPromoValidationResponse } from '../../../app/services/api/backend-types';

/**
 * Real-ветка promotionsApi.validate: сквозная проверка конверта {data},
 * метода/пути/тела и нормализации ошибки 422 {error:{message}}.
 * http не мокаем — подменяем глобальный $fetch (как в http.spec).
 */

vi.mock('../../../app/services/api/cookies', () => ({
  readSessionCookie: () => null,
  readTenantCookie: () => 'demo-shaurma',
  writeSessionCookie: vi.fn(),
  writeTenantCookie: vi.fn(),
}));

const fetchMock = vi.fn();

type Globals = typeof globalThis & {
  $fetch?: typeof fetchMock;
  useRuntimeConfig?: () => {
    public: { apiBaseUrl: string; enableMocks: boolean };
  };
};

const g = globalThis as Globals;

const QUOTE_ROW: BackendPromoValidationResponse = {
  valid: true,
  code: 'SALE10',
  promotionId: '550e8400-e29b-41d4-a716-446655440000',
  promoCodeId: '660e8400-e29b-41d4-a716-446655440001',
  type: 'PERCENT',
  discountKopecks: 1000,
};

const INPUT = {
  code: 'SALE10',
  subtotalKopecks: 10_000,
  deliveryFeeKopecks: 2_000,
};

beforeEach(() => {
  fetchMock.mockReset();
  g.$fetch = fetchMock;
  g.useRuntimeConfig = () => ({
    public: { apiBaseUrl: 'http://backend.test/api/v1', enableMocks: false },
  });
});

afterEach(() => {
  delete g.$fetch;
  delete g.useRuntimeConfig;
});

describe('promotionsApi.validate — real backend', () => {
  it('POST /tenant/promotions/validate с суммами; {data:{discountKopecks:1000}} → промо-скидка', async () => {
    // apiFetch разворачивает конверт {data} — $fetch возвращает сырой конверт.
    fetchMock.mockResolvedValueOnce({ data: QUOTE_ROW });

    const result = await promotionsApi.validate('demo-shaurma', INPUT);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/tenant/promotions/validate');
    expect(options).toMatchObject({
      method: 'POST',
      baseURL: 'http://backend.test/api/v1',
    });
    expect(options.body).toEqual({
      code: 'SALE10',
      subtotalKopecks: 10_000,
      deliveryFeeKopecks: 2_000,
    });
    // X-Tenant-Slug проставляет http-слой (руками заголовок в endpoint не добавляем).
    const headers = options.headers as Record<string, string>;
    expect(headers['X-Tenant-Slug']).toBe('demo-shaurma');

    expect(result).toEqual({ ...QUOTE_ROW, valid: true });
    expect(result.discountKopecks).toBe(1000);
    expect(result.type).toBe('PERCENT');
  });

  it('422 {error:{message}} → пробрасывается Error с русским сообщением промокода', async () => {
    fetchMock.mockRejectedValueOnce({
      statusCode: 422,
      data: {
        error: { code: 'VALIDATION_ERROR', message: 'Промокод недействителен' },
      },
    });

    await expect(promotionsApi.validate('demo-shaurma', INPUT)).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Промокод недействителен',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('FREE_DELIVERY: скидка из ответа проходит без изменения (копейки, не рубли)', async () => {
    const freeDelivery: BackendPromoValidationResponse = {
      ...QUOTE_ROW,
      code: 'FREE',
      type: 'FREE_DELIVERY',
      discountKopecks: 2_000,
    };
    fetchMock.mockResolvedValueOnce({ data: freeDelivery });

    const result = await promotionsApi.validate('demo-shaurma', {
      ...INPUT,
      code: 'FREE',
      subtotalKopecks: 10_000,
      deliveryFeeKopecks: 2_000,
    });

    expect(result.type).toBe('FREE_DELIVERY');
    expect(result.discountKopecks).toBe(2_000);
  });
});
