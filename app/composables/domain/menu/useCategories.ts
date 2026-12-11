/** Категории меню. */

import { useMenuStore } from '../../../stores/domain/menu';
import type { Category } from '../../../types/domains/menu';

export function useCategories(tenantSlug: string) {
  const store = useMenuStore();

  async function load(): Promise<Category[]> {
    await store.loadCategories(tenantSlug);
    return store.categories;
  }

  function selectCategory(categoryId: string | null): void {
    store.setFilters({ categoryId });
  }

  return {
    categories: computed(() => store.categories),
    activeCategoryId: computed(() => store.filters.categoryId),
    load,
    selectCategory,
  };
}