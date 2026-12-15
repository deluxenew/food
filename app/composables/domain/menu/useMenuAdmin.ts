/**
 * Админ-меню: CRUD категорий/товаров/модификаторов через menu-store.
 *
 * @param tenantSlug — getter/ref (P2-2 паттерн): slug резолвится в момент
 * вызова, поэтому после смены тенанта действия не «залипают» на старом.
 */

import { toValue, computed, type MaybeRefOrGetter } from 'vue';
import { useMenuStore } from '../../../stores/domain/menu';
import type {
  Category,
  CategoryPayload,
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
  Product,
  ProductPayload,
} from '../../../types/domains/menu';

export function useMenuAdmin(tenantSlug: MaybeRefOrGetter<string>) {
  const store = useMenuStore();

  function slugNow(): string {
    return toValue(tenantSlug);
  }

  /** Загрузка всех списков для админки (включая скрытые/stop-list). */
  async function loadAdmin(): Promise<void> {
    const slug = slugNow();
    if (!slug) return;
    await Promise.all([
      store.loadAdminCategories(slug),
      store.loadAdminProducts(slug),
    ]);
    // Группы модификаторов — после товаров (собираются из их деталей).
    await store.adminLoadProductModifiers(slug);
  }

  return {
    store,
    categories: computed(() => store.categories),
    products: computed(() => store.products),
    modifierGroups: computed(() => store.modifierGroups),
    loading: computed(() => store.loading),
    saving: computed(() => store.adminSaving),
    error: computed(() => store.adminError),
    loadAdmin,
    resetAdmin: store.resetAdmin,

    // Категории: возвращают true при успехе; текст ошибки — store.adminError.
    createCategory: (payload: CategoryPayload): Promise<boolean> => store.adminCreateCategory(slugNow(), payload),
    updateCategory: (id: string, payload: CategoryPayload): Promise<boolean> => store.adminUpdateCategory(slugNow(), id, payload),
    deleteCategory: (id: string): Promise<boolean> => store.adminDeleteCategory(slugNow(), id),

    createProduct: (payload: ProductPayload): Promise<boolean> => store.adminCreateProduct(slugNow(), payload),
    updateProduct: (id: string, payload: ProductPayload): Promise<boolean> => store.adminUpdateProduct(slugNow(), id, payload),
    deleteProduct: (id: string): Promise<boolean> => store.adminDeleteProduct(slugNow(), id),
    uploadPhoto: (file: File): Promise<string | null> => store.adminUploadPhoto(slugNow(), file),

    createModifier: (productId: string, payload: ModifierPayload): Promise<boolean> => store.adminCreateModifier(slugNow(), productId, payload),
    updateModifier: (id: string, payload: ModifierPayload): Promise<boolean> => store.adminUpdateModifier(slugNow(), id, payload),
    deleteModifier: (id: string): Promise<boolean> => store.adminDeleteModifier(slugNow(), id),

    createOption: (modifierId: string, payload: ModifierOptionPayload): Promise<boolean> => store.adminCreateOption(slugNow(), modifierId, payload),
    updateOption: (modifierId: string, optionId: string, payload: ModifierOptionPayload): Promise<boolean> => store.adminUpdateOption(slugNow(), modifierId, optionId, payload),
    deleteOption: (modifierId: string, optionId: string): Promise<boolean> => store.adminDeleteOption(slugNow(), modifierId, optionId),
  };
}

/** Типизация для форм: доменная строка категории/товара (для prop'ов). */
export type AdminCategory = Category;
export type AdminProduct = Product;
export type AdminModifierGroup = ModifierGroup;