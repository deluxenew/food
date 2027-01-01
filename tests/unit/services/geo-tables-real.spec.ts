import { beforeEach, describe, expect, it, vi } from 'vitest';
import { geoApi } from '../../../app/services/api/endpoints/geo';
import { tablesApi } from '../../../app/services/api/endpoints/tables';

/**
 * Real-режим geo/tables: endpoint'ы ходят через http apiFetch.
 * Паритет контракта: GET /geo/autocomplete (публичный, q/limit в query),
 * GET /tenant/tables/qr/:token (tenant-заголовок), ответ-конверт {data}.
 */

const apiFetch = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
  apiFetchList: vi.fn(),
}));

vi.mock('../../../app/services/mock/mockMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../app/services/mock/mockMode')>();
  return { ...actual, isMockMode: () => false };
});

beforeEach(() => {
  apiFetch.mockReset();
});

describe('geoApi.autocomplete (real)', () => {
  it('шлёт q/limit в query без tenantSlug (публичный эндпоинт)', async () => {
    apiFetch.mockResolvedValueOnce([{ label: 'Москва, Тверская, 1', lat: 55.76, lon: 37.61 }]);

    const rows = await geoApi.autocomplete('Тверская');

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![0]).toBe('/geo/autocomplete');
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ query: { q: 'Тверская', limit: 5 } });
    expect(rows).toEqual([{ label: 'Москва, Тверская, 1', lat: 55.76, lon: 37.61 }]);
  });

  it('битые записи (нет label / NaN-координаты) отфильтровываются', async () => {
    apiFetch.mockResolvedValueOnce([
      { label: 'ok', lat: 1, lon: 2 },
      { label: '', lat: 1, lon: 2 },
      { label: 'nan', lat: Number.NaN, lon: 2 },
    ]);

    const rows = await geoApi.autocomplete('ok');

    expect(rows).toEqual([{ label: 'ok', lat: 1, lon: 2 }]);
  });

  it('q короче 2 символов не дёргает сеть', async () => {
    await expect(geoApi.autocomplete('я')).resolves.toEqual([]);
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('tablesApi.resolveQr (real)', () => {
  it('кодирует токен в путь и шлёт tenantSlug', async () => {
    apiFetch.mockResolvedValueOnce({ tableId: 'tbl-1', label: 'Стол 3' });

    const context = await tablesApi.resolveQr('demo-shaurma', 'tok/1?');

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![0]).toBe('/tenant/tables/qr/tok%2F1%3F');
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ tenantSlug: 'demo-shaurma' });
    expect(context).toEqual({ tableId: 'tbl-1', label: 'Стол 3' });
  });
});