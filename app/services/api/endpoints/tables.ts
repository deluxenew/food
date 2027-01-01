/**
 * Tables API: публичное разрешение QR-токена стола (GET /tenant/tables/qr/:token).
 *
 * Real: гость сканирует QR и открывает /client/menu?tenant=<slug>&table=<token>;
 * tenant определяется заголовком X-Tenant-Slug (http-слой). Недействительный
 * токен → 404 «QR-код стола недействителен».
 *
 * Mock: tableRepository — детерминированная демо-метка стола.
 */

import { apiFetch } from '../http';
import type { BackendTableQrRow } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { tableRepository } from '../../mock/repositories/tableRepository';
import type { TableQrContext } from '../../../types/domains/tables';

export const tablesApi = {
  /** Разрешить QR-токен в стол: tableId + метка (уходят в заказ). */
  async resolveQr(tenantSlug: string, token: string): Promise<TableQrContext> {
    if (isMockMode()) return tableRepository.resolveByToken(token);
    return apiFetch<BackendTableQrRow>(`/tenant/tables/qr/${encodeURIComponent(token)}`, {
      tenantSlug,
    });
  },
};