/** Меню: загрузка категорий и товаров тенанта. */

import { useMenuStore } from '../../../stores/domain/menu';
import { menuApi } from '../../../services/api/endpoints/menu';
import type { Product, ProductWithModifiers } from '../../../types/domains/menu';

export function useMenu(tenantSlug: string) {
  const store = useMenuStore();

  async function loadAll(): Promise<void> {
    await Promise.all([store.loadCategories(tenantSlug), store.loadProducts(tenantSlug)]);
  }

  async function loadProduct(slug: string): Promise<ProductWithModifiers | null> {
    try {
      return (await menuApi.getProductWithModifiers(tenantSlug, slug)) as ProductWithModifiers;
    } catch {
      return null;
    }
  }

  async function toggleStopList(product: Product): Promise<void> {
    const updated = await menuApi.toggleStopList(product.id, !product.isStopList, tenantSlug);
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