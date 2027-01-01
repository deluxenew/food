/**
 * Mock QR-столов (GET /tenant/tables/qr/:token). Мок не хранит реальные токены:
 * любой непустой токен резолвится в детерминированную демо-метку стола
 * (паритет успеха backend), пустой токен → 404 «QR-код стола недействителен».
 */
import { MockApiError, simulateLatency } from '../mockMode';
import type { TableQrContext } from '../../../types/domains/tables';

/** Стабильный mock-идентификатор (UUID-подобная строка контракта). */
export const MOCK_TABLE_ID = '00000000-0000-4000-8000-000000000020';

export const tableRepository = {
  async resolveByToken(token: string): Promise<TableQrContext> {
    await simulateLatency(80);
    if (!token.trim()) {
      throw new MockApiError(404, 'QR-код стола недействителен');
    }
    return { tableId: MOCK_TABLE_ID, label: 'Стол 7' };
  },
};