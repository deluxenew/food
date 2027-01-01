/**
 * Store QR-контекста стола (заказ за столом).
 *
 * Гость сканирует QR → /client/menu?tenant=<slug>&table=<token> → страница
 * меню резолвит токен (GET /tenant/tables/qr/:token) и запоминает стол;
 * контекст переживает клиентскую навигацию (меню → корзина → checkout) и
 * уходит в заказ как tableId/tableLabel. При смене тенанта контекст сбрасывается.
 */

import { defineStore } from 'pinia';
import { tablesApi } from '../services/api/endpoints/tables';
import type { TableQrContext } from '../types/domains/tables';

interface TableState {
  context: TableQrContext | null;
  /** Тенант, для которого разрешён токен (защита от чужого контекста). */
  tenantSlug: string | null;
  loading: boolean;
  error: string | null;
}

export const useTableStore = defineStore('table', {
  state: (): TableState => ({
    context: null,
    tenantSlug: null,
    loading: false,
    error: null,
  }),

  getters: {
    tableId: (state): string | null => state.context?.tableId ?? null,
    label: (state): string | null => state.context?.label ?? null,
    isResolved: (state): boolean => state.context !== null,
  },

  actions: {
    /** Разрешает QR-токен; недействительный токен → error, контекст не ставится. */
    async resolve(tenantSlug: string, token: string): Promise<TableQrContext | null> {
      this.loading = true;
      this.error = null;
      try {
        const context = await tablesApi.resolveQr(tenantSlug, token);
        this.context = context;
        this.tenantSlug = tenantSlug;
        return context;
      } catch (error) {
        this.context = null;
        this.tenantSlug = null;
        this.error = error instanceof Error ? error.message : 'TABLE_RESOLVE_FAILED';
        return null;
      } finally {
        this.loading = false;
      }
    },

    clear(): void {
      this.context = null;
      this.tenantSlug = null;
      this.error = null;
    },
  },
});