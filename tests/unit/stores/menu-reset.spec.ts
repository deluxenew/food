import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useMenuStore } from '../../../app/stores/domain/menu';
import type { Category, Product } from '../../../app/types/domains/menu';

function fakeCategory(): Category {
  return {
    id: 'c1',
    tenantSlug: 'demo-shaurma',
    name: 'Шаурма',
    slug: 'shaurma',
    position: 1,
    isActive: true,
  };
}

function fakeProduct(): Product {
  return {
    id: 'p1',
    tenantSlug: 'demo-shaurma',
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
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe('menu store reset (P2-2)', () => {
  it('reset очищает категории, товары и фильтры', () => {
    const store = useMenuStore();
    store.categories = [fakeCategory()];
    store.products = [fakeProduct()];
    store.setFilters({ search: 'шаурма', maxPrice: 30000 });

    store.reset();

    expect(store.categories).toEqual([]);
    expect(store.products).toEqual([]);
    expect(store.filters).toEqual({ categoryId: null, search: '', onlyAvailable: true, maxPrice: null });
    expect(store.error).toBeNull();
    expect(store.loading).toBe(false);
  });
});
