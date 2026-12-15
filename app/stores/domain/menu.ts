/** Доменный store меню (витрина + админ-CRUD). */

import { defineStore } from 'pinia';
import { menuApi } from '../../services/api/endpoints/menu';
import type {
  Category,
  CategoryPayload,
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
  Product,
  ProductFilters,
  ProductPayload,
} from '../../types/domains/menu';

interface MenuState {
  categories: Category[];
  products: Product[];
  modifierGroups: ModifierGroup[];
  loading: boolean;
  error: string | null;
  filters: ProductFilters;
  /** Админ-CRUD: индикатор сохранения + ошибка последней мутации. */
  adminSaving: boolean;
  adminError: string | null;
}

function defaultFilters(): ProductFilters {
  return { categoryId: null, search: '', onlyAvailable: true, maxPrice: null };
}

/** Обёртка admin-мутации: saving/error-состояние + перезагрузка данных. */
export async function runAdminMutation(
  store: ReturnType<typeof useMenuStore>,
  tenantSlug: string,
  mutation: () => Promise<unknown>,
  failureMessage: string,
): Promise<boolean> {
  store.adminSaving = true;
  store.adminError = null;
  try {
    await mutation();
    await store.adminReload(tenantSlug);
    return true;
  } catch (error) {
    store.adminError = error instanceof Error ? error.message : failureMessage;
    return false;
  } finally {
    store.adminSaving = false;
  }
}

export const useMenuStore = defineStore('menu', {
  state: (): MenuState => ({
    categories: [],
    products: [],
    modifierGroups: [],
    loading: false,
    error: null,
    filters: defaultFilters(),
    adminSaving: false,
    adminError: null,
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
      this.adminSaving = false;
      this.adminError = null;
    },

    /* ------------------------------ admin-CRUD ------------------------------ */

    /** Категории/товары для админки: включая скрытые и stop-list. */
    async loadAdminCategories(tenantSlug: string): Promise<void> {
      try {
        this.categories = await menuApi.adminListCategories(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_CATEGORIES_FAILED';
      }
    },

    async loadAdminProducts(tenantSlug: string): Promise<void> {
      this.loading = true;
      try {
        this.products = await menuApi.adminListProducts(tenantSlug);
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_PRODUCTS_FAILED';
      } finally {
        this.loading = false;
      }
    },

    /**
     * Админ-список групп модификаторов собирается из деталей каждого товара
     * (GET /admin/menu/products/:id): витрина GET /menu не показывает
     * stop-list, а админка обязана видеть группы и скрытых товаров.
     */
    async adminLoadProductModifiers(tenantSlug: string): Promise<void> {
      this.loading = true;
      try {
        const details = await Promise.all(this.products.map((product) => menuApi.adminGetProduct(tenantSlug, product.id)));
        const groups = new Map<string, ModifierGroup>();
        for (const detail of details) {
          for (const group of detail.modifierGroups) groups.set(group.id, group);
        }
        this.modifierGroups = [...groups.values()];
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'MENU_MODIFIERS_FAILED';
      } finally {
        this.loading = false;
      }
    },

    /** Перезагрузка данных после админ-мутации: сначала списки, затем группы. */
    async adminReload(tenantSlug: string): Promise<void> {
      await Promise.all([this.loadAdminCategories(tenantSlug), this.loadAdminProducts(tenantSlug)]);
      await this.adminLoadProductModifiers(tenantSlug);
    },

    async adminCreateCategory(tenantSlug: string, payload: CategoryPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminCreateCategory(tenantSlug, payload), 'Не удалось создать категорию');
    },

    async adminUpdateCategory(tenantSlug: string, id: string, payload: CategoryPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminUpdateCategory(tenantSlug, id, payload), 'Не удалось обновить категорию');
    },

    async adminDeleteCategory(tenantSlug: string, id: string): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminDeleteCategory(tenantSlug, id), 'Не удалось удалить категорию');
    },

    async adminCreateProduct(tenantSlug: string, payload: ProductPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminCreateProduct(tenantSlug, payload), 'Не удалось создать товар');
    },

    async adminUpdateProduct(tenantSlug: string, id: string, payload: ProductPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminUpdateProduct(tenantSlug, id, payload), 'Не удалось обновить товар');
    },

    async adminDeleteProduct(tenantSlug: string, id: string): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminDeleteProduct(tenantSlug, id), 'Не удалось удалить товар');
    },

    /** Фото: возвращает URL (null — ошибка, текст в adminError). */
    async adminUploadPhoto(tenantSlug: string, file: File): Promise<string | null> {
      this.adminSaving = true;
      this.adminError = null;
      try {
        return await menuApi.adminUploadPhoto(tenantSlug, file);
      } catch (error) {
        this.adminError = error instanceof Error ? error.message : 'Не удалось загрузить фото';
        return null;
      } finally {
        this.adminSaving = false;
      }
    },

    async adminCreateModifier(tenantSlug: string, productId: string, payload: ModifierPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminCreateModifier(tenantSlug, productId, payload), 'Не удалось создать модификатор');
    },

    async adminUpdateModifier(tenantSlug: string, id: string, payload: ModifierPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminUpdateModifier(tenantSlug, id, payload), 'Не удалось обновить модификатор');
    },

    async adminDeleteModifier(tenantSlug: string, id: string): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminDeleteModifier(tenantSlug, id), 'Не удалось удалить модификатор');
    },

    async adminCreateOption(tenantSlug: string, modifierId: string, payload: ModifierOptionPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminCreateOption(tenantSlug, modifierId, payload), 'Не удалось создать опцию');
    },

    async adminUpdateOption(tenantSlug: string, modifierId: string, optionId: string, payload: ModifierOptionPayload): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminUpdateOption(tenantSlug, modifierId, optionId, payload), 'Не удалось обновить опцию');
    },

    async adminDeleteOption(tenantSlug: string, modifierId: string, optionId: string): Promise<boolean> {
      return runAdminMutation(this, tenantSlug, () => menuApi.adminDeleteOption(tenantSlug, modifierId, optionId), 'Не удалось удалить опцию');
    },

    /** Сброс admin-состояния (открытие форм, смена тенанта). */
    resetAdmin(): void {
      this.adminSaving = false;
      this.adminError = null;
    },
  },
});