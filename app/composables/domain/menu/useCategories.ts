/** Категории меню. */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useMenuStore } from '../../../stores/domain/menu';
import type { Category } from '../../../types/domains/menu';

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useCategories(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useMenuStore();

  async function load(): Promise<Category[]> {
    await store.loadCategories(toValue(tenantSlug));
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
