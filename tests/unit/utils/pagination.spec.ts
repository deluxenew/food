import { describe, expect, it } from 'vitest';
import { paginate } from '../../../app/utils/pagination';

/**
 * N8: клиентская пагинация списка заказов (AdminOrdersPage, 20 на страницу).
 */
describe('paginate (N8)', () => {
  it('пустой список — одна «пустая» страница', () => {
    const result = paginate([], 1, 20);
    expect(result.items).toEqual([]);
    expect(result.totalPages).toBe(1);
    expect(result.page).toBe(1);
  });

  it('первая страница — ровно pageSize элементов', () => {
    const items = Array.from({ length: 26 }, (_, i) => i);
    const result = paginate(items, 1, 20);
    expect(result.items).toHaveLength(20);
    expect(result.items[0]).toBe(0);
    expect(result.totalPages).toBe(2);
  });

  it('последняя страница — остаток', () => {
    const items = Array.from({ length: 26 }, (_, i) => i);
    const result = paginate(items, 2, 20);
    expect(result.items).toHaveLength(6);
    expect(result.items[0]).toBe(20);
  });

  it('страница за пределами — кламп к последней', () => {
    const items = Array.from({ length: 26 }, (_, i) => i);
    const result = paginate(items, 99, 20);
    expect(result.page).toBe(2);
    expect(result.items).toHaveLength(6);
  });

  it('нулевая/дробная страница — кламп к первой', () => {
    const items = Array.from({ length: 5 }, (_, i) => i);
    expect(paginate(items, 0, 20).page).toBe(1);
    expect(paginate(items, -3, 20).page).toBe(1);
  });

  it('pageSize <= 0 поднимается до 1', () => {
    const result = paginate(['a', 'b'], 1, 0);
    expect(result.items).toEqual(['a']);
    expect(result.totalPages).toBe(2);
  });
});