import { beforeEach, describe, expect, it, vi } from 'vitest';
import { menuApi } from '../../../app/services/api/endpoints/menu';
import type { Product } from '../../../app/types/domains/menu';

const apiFetch = vi.fn();
const mapProductRow = vi.fn();

vi.mock('../../../app/services/api/http', () => ({
  apiFetch: (...args: unknown[]) => apiFetch(...args),
}));

vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => false,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {},
}));

vi.mock('../../../app/services/api/mappers', () => ({
  mapProductRow: (...args: unknown[]) => mapProductRow(...args),
  flattenPublicMenu: () => [],
  mapMenuCategory: vi.fn(),
}));

const SLUG = 'demo-shaurma';

function fakeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    tenantSlug: SLUG,
    categoryId: 'c1',
    name: 'Шаурма',
    slug: 'shaurma',
    description: null,
    basePrice: 25000,
    oldPrice: null,
    preparationTimeMin: 10,
    weightGrams: 300,
    calories: 500,
    imageUrl: null,
    icon: null,
    isActive: true,
    isStopList: false,
    modifierGroups: [],
    ...overrides,
  };
}

beforeEach(() => {
  apiFetch.mockReset();
  mapProductRow.mockReset();
  mapProductRow.mockReturnValue(fakeProduct({ isStopList: true }));
});

describe('menuApi.toggleStopList (P1-8)', () => {
  it('передаёт tenantSlug в apiFetch и в mapProductRow', async () => {
    apiFetch.mockResolvedValueOnce({ id: 'p1', isAvailable: false });

    await menuApi.toggleStopList('p1', true, SLUG);

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch.mock.calls[0]![1]).toMatchObject({ tenantSlug: SLUG, method: 'PUT' });
    // mapProductRow получил непустой slug (было mapProductRow(row, '')).
    expect(mapProductRow).toHaveBeenCalledWith({ id: 'p1', isAvailable: false }, SLUG);
  });
});

describe('menuApi.getProductBySlug (P1-8)', () => {
  it('опечатка исправлена: «Товар ... не найден»', async () => {
    apiFetch.mockResolvedValueOnce([]);
    await expect(menuApi.getProductBySlug(SLUG, 'no-such')).rejects.toThrow('Товар "no-such" не найден');
  });
});