/** Доменный store меню (витрина + админ). */

import { defineStore } from 'pinia';
import { menuApi } from '../../services/api/endpoints/menu';
import type { Category, ModifierGroup, Product, ProductFilters } from '../../types/domains/menu';

interface MenuState {
  categories: Category[];
  products: Product[];
  modifierGroups: ModifierGroup[];
  loading: boolean;
  error: string | null;
  filters: ProductFilters;
}

function defaultFilters(): ProductFilters {
  return { categoryId: null, search: '', onlyAvailable: true, maxPrice: null };
}

export const useMenuStore = defineStore('menu', {
  state: (): MenuState => ({
    categories: [],
    products: [],
    modifierGroups: [],
    loading: false,
    error: null,
    filters: defaultFilters(),
  }),

  getters: {
    /** Для витрины: только активные, не stop-list. */
    visibleProducts: (state): Product[] =>
      state.products.filter((product) => product.isActive && !product.isStopList),

    categoryById: (state) => (id: string): Category | undefined =>
      state.categories.find((category) => category.id === id),
  },

  actions: {
    async loadCategories(tenantSlug: string): Promise<void> {
      try {
        this.categories = await menuApi.getCategories(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_CATEGORIES_FAILED';
      }
    },

    async loadProducts(tenantSlug: string): Promise<void> {
      this.loading = true;
      this.error = null;
      try {
        this.products = await menuApi.getProducts(tenantSlug, this.filters);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_PRODUCTS_FAILED';
      } finally {
        this.loading = false;
      }
    },

    async loadModifierGroups(tenantSlug: string): Promise<void> {
      try {
        this.modifierGroups = await menuApi.getModifierGroups(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_MODIFIERS_FAILED';
      }
    },

    setFilters(filters: Partial<ProductFilters>): void {
      this.filters = { ...this.filters, ...filters };
    },

    resetFilters(): void {
      this.filters = defaultFilters();
    },

    /** Точечная замена позиции после мутации (без полного reload). */
    replaceProduct(product: Product): void {
      const index = this.products.findIndex((entry) => entry.id === product.id);
      if (index >= 0) this.products[index] = product;
    },

    /** Полный сброс tenant-scoped состояния (при смене тенанта, P2-2). */
    reset(): void {
      this.categories = [];
      this.products = [];
      this.modifierGroups = [];
      this.loading = false;
      this.error = null;
      this.filters = defaultFilters();
    },
  },
});