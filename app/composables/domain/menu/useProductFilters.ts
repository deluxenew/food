/**
 * Фильтры товаров. applyProductFilters — чистая функция (покрыта тестами),
 * composable добавляет состояние store.
 */

import { computed, toValue, type MaybeRefOrGetter } from 'vue';
import { useMenuStore } from '../../../stores/domain/menu';
import type { Product, ProductFilters } from '../../../types/domains/menu';

/** Клиентская фильтрация (используется и в тестах, и как fallback для real API). */
export function applyProductFilters(products: Product[], filters: Partial<ProductFilters>): Product[] {
  return products.filter((product) => {
    if (filters.categoryId && product.categoryId !== filters.categoryId) return false;
    if (filters.search) {
      const needle = filters.search.toLowerCase();
      if (!product.name.toLowerCase().includes(needle)) return false;
    }
    if (filters.onlyAvailable && (product.isStopList || !product.isActive)) return false;
    if (filters.maxPrice !== undefined && filters.maxPrice !== null && product.basePrice > filters.maxPrice) {
      return false;
    }
    return true;
  });
}

/**
 * @param tenantSlug — ref/getter (N4): slug резолвится в момент вызова,
 * поэтому после смены тенанта не «залипает» старое значение.
 */
export function useProductFilters(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useMenuStore();

  function setFilters(filters: Partial<ProductFilters>): void {
    store.setFilters(filters);
  }

  function reset(): void {
    store.resetFilters();
  }

  /** Перезагрузить с текущими фильтрами. */
  async function apply(): Promise<void> {
    await store.loadProducts(toValue(tenantSlug));
  }

  return {
    filters: computed(() => store.filters),
    setFilters,
    reset,
    apply,
  };
}
