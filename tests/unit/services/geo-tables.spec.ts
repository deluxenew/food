import { describe, expect, it, vi } from 'vitest';
import { geoRepository } from '../../../app/services/mock/repositories/geoRepository';
import { MOCK_TABLE_ID, tableRepository } from '../../../app/services/mock/repositories/tableRepository';
import { MockApiError } from '../../../app/services/mock/mockMode';
import { geoApi } from '../../../app/services/api/endpoints/geo';
import { tablesApi } from '../../../app/services/api/endpoints/tables';

// Mock-режим по умолчанию: репозитории и endpoints работают офлайн.
vi.mock('../../../app/services/mock/mockMode', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../app/services/mock/mockMode')>();
  return { ...actual, isMockMode: () => true };
});

describe('geoRepository (mock GET /geo/autocomplete)', () => {
  it('q короче 2 символов → пустой список (паритет backend)', async () => {
    await expect(geoRepository.suggest('')).resolves.toEqual([]);
    await expect(geoRepository.suggest('м')).resolves.toEqual([]);
  });

  it('подстрока регистронезависима; нет совпадений → []', async () => {
    const found = await geoRepository.suggest('тверская');
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((item) => item.label.toLowerCase().includes('тверская'))).toBe(true);

    await expect(geoRepository.suggest('абракадабра')).resolves.toEqual([]);
  });

  it('limit режет список; записи — копии (не ссылки на справочник)', async () => {
    const rows = await geoRepository.suggest('москва', 2);
    expect(rows).toHaveLength(2);
    rows[0]!.label = 'изменено';
    const again = await geoRepository.suggest('москва', 2);
    expect(again[0]?.label).not.toBe('изменено');
  });
});

describe('tableRepository (mock GET /tenant/tables/qr/:token)', () => {
  it('валидный токен → детерминированная демо-метка стола', async () => {
    await expect(tableRepository.resolveByToken('abc123')).resolves.toEqual({
      tableId: MOCK_TABLE_ID,
      label: 'Стол 7',
    });
  });

  it('пустой токен → 404 «QR-код стола недействителен» (паритет backend)', async () => {
    await expect(tableRepository.resolveByToken('   ')).rejects.toMatchObject({
      name: 'MockApiError',
      status: 404,
      message: 'QR-код стола недействителен',
    });
  });
});

describe('geoApi / tablesApi (mock-режим)', () => {
  it('geoApi.autocomplete: q<2 → [] без обращения к репозиторию', async () => {
    await expect(geoApi.autocomplete('  м ')).resolves.toEqual([]);
  });

  it('geoApi.autocomplete: длинный q → подсказки mock-справочника', async () => {
    const rows = await geoApi.autocomplete('Красная');
    expect(rows.some((row) => row.label.includes('Красная площадь'))).toBe(true);
    expect(rows.every((row) => Number.isFinite(row.lat) && Number.isFinite(row.lon))).toBe(true);
  });

  it('tablesApi.resolveQr: mock-токен → контекст стола', async () => {
    await expect(tablesApi.resolveQr('demo-shaurma', 'token-1')).resolves.toEqual({
      tableId: MOCK_TABLE_ID,
      label: 'Стол 7',
    });
  });

  it('tablesApi.resolveQr: пустой токен пробрасывает 404', async () => {
    await expect(tablesApi.resolveQr('demo-shaurma', '')).rejects.toBeInstanceOf(MockApiError);
  });
});