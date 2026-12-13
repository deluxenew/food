/** Меню: загрузка категорий и товаров тенанта. */

import { toValue, type MaybeRefOrGetter } from 'vue';
import { useMenuStore } from '../../../stores/domain/menu';
import { menuApi } from '../../../services/api/endpoints/menu';
import type { Product, ProductWithModifiers } from '../../../types/domains/menu';

/**
 * @param tenantSlug — может быть getter/ref (P2-2): slug резолвится в момент
 * вызова, поэтому после смены тенанта не «залипает» старое значение.
 */
export function useMenu(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useMenuStore();

  /** Резолв slug на момент вызова + защита от пустого (нет тенанта). */
  function slugNow(): string {
    return toValue(tenantSlug);
  }

  async function loadAll(): Promise<void> {
    const slug = slugNow();
    if (!slug) return;
    await Promise.all([store.loadCategories(slug), store.loadProducts(slug)]);
  }

  async function loadProduct(slug: string): Promise<ProductWithModifiers | null> {
    try {
      return (await menuApi.getProductWithModifiers(slugNow(), slug)) as ProductWithModifiers;
    } catch {
      return null;
    }
  }

  async function toggleStopList(product: Product): Promise<void> {
    const updated = await menuApi.toggleStopList(product.id, !product.isStopList, slugNow());
    // Точечное обновление позиции — полный reload не нужен.
    store.replaceProduct(updated);
  }

  return {
    store,
    categories: computed(() => store.categories),
    products: computed(() => store.visibleProducts),
    allProducts: computed(() => store.products),
    modifierGroups: computed(() => store.modifierGroups),
    filters: computed(() => store.filters),
    loading: computed(() => store.loading),
    loadAll,
    loadCategories: (slug: string) => store.loadCategories(slug),
    loadProducts: (slug: string) => store.loadProducts(slug),
    loadProduct,
    toggleStopList,
    setFilters: store.setFilters,
    resetFilters: store.resetFilters,
  };
}
