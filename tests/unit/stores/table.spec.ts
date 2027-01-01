import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useTableStore } from '../../../app/stores/table';

/**
 * Store QR-стола: успех resolve фиксирует контекст+тенант;
 * недействительный токен → error, контекст не ставится; clear сбрасывает.
 */

const resolveQr = vi.fn();

vi.mock('../../../app/services/api/endpoints/tables', () => ({
  tablesApi: {
    resolveQr: (...args: unknown[]) => resolveQr(...args),
  },
}));

beforeEach(() => {
  setActivePinia(createPinia());
  resolveQr.mockReset();
});

describe('tableStore.resolve', () => {
  it('успех: контекст стола и тенант зафиксированы', async () => {
    resolveQr.mockResolvedValueOnce({ tableId: 'tbl-1', label: 'Стол 7' });
    const store = useTableStore();

    const context = await store.resolve('demo-shaurma', 'tok-1');

    expect(context).toEqual({ tableId: 'tbl-1', label: 'Стол 7' });
    expect(store.isResolved).toBe(true);
    expect(store.tableId).toBe('tbl-1');
    expect(store.label).toBe('Стол 7');
    expect(store.tenantSlug).toBe('demo-shaurma');
    expect(store.error).toBeNull();
  });

  it('невалидный токен: error сообщение, контекст не ставится', async () => {
    resolveQr.mockRejectedValueOnce(new Error('QR-код стола недействителен'));
    const store = useTableStore();

    const context = await store.resolve('demo-shaurma', 'bad');

    expect(context).toBeNull();
    expect(store.isResolved).toBe(false);
    expect(store.error).toBe('QR-код стола недействителен');
    expect(store.tenantSlug).toBeNull();
  });

  it('clear сбрасывает контекст и ошибку', async () => {
    resolveQr.mockResolvedValueOnce({ tableId: 'tbl-1', label: 'Стол 7' });
    const store = useTableStore();
    await store.resolve('demo-shaurma', 'tok-1');

    store.clear();

    expect(store.isResolved).toBe(false);
    expect(store.tableId).toBeNull();
    expect(store.label).toBeNull();
    expect(store.tenantSlug).toBeNull();
    expect(store.error).toBeNull();
  });
});