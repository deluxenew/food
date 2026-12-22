/** Mock-репозиторий меню: категории, товары, модификаторы + админ-CRUD. */

import type {
  Category,
  CategoryPayload,
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
  Product,
  ProductFilters,
  ProductPayload,
} from '../../../types/domains/menu';
import { categories } from '../data/categories';
import { findModifierGroups, modifierGroups, products } from '../data/products';
import { filesRepository } from './filesRepository';
import { MockNotFoundError, simulateLatency } from '../mockMode';
import { safeUUID } from '../../../utils/uuid';

function applyFilters(product: Product, filters?: Partial<ProductFilters>): boolean {
  if (filters?.categoryId && product.categoryId !== filters.categoryId) return false;
  if (filters?.search) {
    const needle = filters.search.toLowerCase();
    if (!product.name.toLowerCase().includes(needle)) return false;
  }
  if (filters?.onlyAvailable && (product.isStopList || !product.isActive)) return false;
  if (filters?.maxPrice !== undefined && filters.maxPrice !== null && product.basePrice > filters.maxPrice) {
    return false;
  }
  return true;
}

/* --------------------------- персистентность мутаций ---------------------------
 * Админ-CRUD мутирует модульные массивы; при полном перезаходе страницы
 * (page.goto в e2e, F5 у пользователя) модуль перечитывается и изменения
 * терялись бы — витрина «не видела» бы созданный товар. Снапшот живёт в
 * sessionStorage (per-tab), как mock-клиенты в authRepository. Node-среда
 * (юнит-тесты) не имеет sessionStorage — персистентность отключается.
 */

const MENU_STORAGE_KEY = 'sp_mock_menu_v1';

interface MenuSnapshot {
  categories: Category[];
  products: Product[];
  modifierGroups: ModifierGroup[];
}

function hydrateFromStorage(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(MENU_STORAGE_KEY);
    if (!raw) return;
    const snapshot = JSON.parse(raw) as Partial<MenuSnapshot>;
    // Мутируем ТОТЖЕ массив (splice), чтобы импортирующие модули видели данные.
    if (Array.isArray(snapshot.categories)) categories.splice(0, categories.length, ...snapshot.categories);
    if (Array.isArray(snapshot.products)) products.splice(0, products.length, ...snapshot.products);
    if (Array.isArray(snapshot.modifierGroups)) modifierGroups.splice(0, modifierGroups.length, ...snapshot.modifierGroups);
  } catch {
    // Повреждённый снапшот — работаем с дефолтными данными.
  }
}

function persist(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(MENU_STORAGE_KEY, JSON.stringify({ categories, products, modifierGroups }));
  } catch {
    // квота/приватный режим — не ломаем UX.
  }
}

hydrateFromStorage();

function assertOldPrice(priceCents: number, oldPriceCents: number | null): void {
  // Инвариант backend (menu.service assertOldPrice): старая цена строго больше текущей.
  if (oldPriceCents !== null && oldPriceCents <= priceCents) {
    throw new Error('Старая цена должна быть больше текущей');
  }
}

/**
 * Семантика payload.imageId (parity resolveImageUrl backend): undefined →
 * imageUrl из payload; null → очистить; uuid → URL живого файла
 * (filesRepository.resolveUrl, нет/чужой → 422 VALIDATION_ERROR {imageId}).
 */
async function resolvePayloadImageUrl(tenantSlug: string, payload: ProductPayload): Promise<string | null> {
  if (payload.imageId === undefined) return payload.imageUrl ?? null;
  if (payload.imageId === null) return null;
  return filesRepository.resolveUrl(tenantSlug, payload.imageId);
}

/* Чтения возвращают КОПИИ объектов (parity с HTTP): backend всегда отдаёт
 * новый граф объектов через JSON, и реактивность Vue зависит от этого —
 * in-place-мутация плюс те же ссылки означают, что прокси кэшируются,
 * prop не меняется и компонент не перерисовывается (ста́лый DOM). */
export const menuRepository = {
  async getCategories(tenantSlug: string): Promise<Category[]> {
    await simulateLatency(60);
    return categories
      .filter((category) => category.tenantSlug === tenantSlug && category.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((category) => ({ ...category }));
  },

  async getProducts(tenantSlug: string, filters?: Partial<ProductFilters>): Promise<Product[]> {
    await simulateLatency(90);
    return products
      .filter((product) => product.tenantSlug === tenantSlug)
      .filter((product) => applyFilters(product, filters))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((product) => ({ ...product }));
  },

  async getProductBySlug(tenantSlug: string, slug: string): Promise<Product> {
    await simulateLatency(60);
    const product = products.find(
      (item) => item.tenantSlug === tenantSlug && item.slug === slug,
    );
    if (!product) {
      throw new MockNotFoundError(`product:${slug}`);
    }
    return { ...product };
  },

  async getModifierGroups(tenantSlug: string): Promise<ModifierGroup[]> {
    await simulateLatency(40);
    return modifierGroups
      .filter((group) => group.tenantSlug === tenantSlug)
      .map((group) => ({ ...group }));
  },

  async getProductWithModifiers(tenantSlug: string, slug: string): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    const product = await this.getProductBySlug(tenantSlug, slug);
    return {
      ...product,
      modifierGroups: findModifierGroups(product.modifierGroupIds).map((group) => ({ ...group })),
    };
  },

  async toggleStopList(productId: string, isStopList: boolean): Promise<Product> {
    await simulateLatency();
    const product = products.find((item) => item.id === productId);
    if (!product) {
      throw new MockNotFoundError(`product:${productId}`);
    }
    product.isStopList = isStopList;
    persist();
    return { ...product };
  },

  /* ------------------------------ admin-CRUD ------------------------------ */

  /** Категории для админки: все, включая скрытые. */
  async adminListCategories(tenantSlug: string): Promise<Category[]> {
    await simulateLatency(60);
    return categories
      .filter((category) => category.tenantSlug === tenantSlug)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((category) => ({ ...category }));
  },

  async createCategory(tenantSlug: string, payload: CategoryPayload): Promise<Category> {
    await simulateLatency();
    if (categories.some((item) => item.tenantSlug === tenantSlug && item.slug === payload.slug)) {
      throw new Error(`Категория с slug "${payload.slug}" уже существует`);
    }
    const category: Category = {
      id: `cat-${safeUUID().slice(0, 8)}`,
      tenantSlug,
      name: payload.name,
      slug: payload.slug,
      description: payload.description ?? null,
      sortOrder: payload.sortOrder,
      isActive: payload.isActive,
      icon: payload.icon,
    };
    categories.push(category);
    persist();
    return { ...category };
  },

  async updateCategory(tenantSlug: string, id: string, payload: CategoryPayload): Promise<Category> {
    await simulateLatency();
    const category = categories.find((item) => item.id === id && item.tenantSlug === tenantSlug);
    if (!category) {
      throw new MockNotFoundError(`category:${id}`);
    }
    if (category.slug !== payload.slug && categories.some((item) => item.tenantSlug === tenantSlug && item.slug === payload.slug)) {
      throw new Error(`Категория с slug "${payload.slug}" уже существует`);
    }
    category.name = payload.name;
    category.slug = payload.slug;
    category.description = payload.description ?? null;
    category.sortOrder = payload.sortOrder;
    category.isActive = payload.isActive;
    category.icon = payload.icon;
    persist();
    return { ...category };
  },

  /** Есть живые товары → ошибка как backend 409 {productsCount}. */
  async deleteCategory(tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    await simulateLatency();
    const index = categories.findIndex((item) => item.id === id && item.tenantSlug === tenantSlug);
    if (index < 0) {
      throw new MockNotFoundError(`category:${id}`);
    }
    const productsCount = products.filter((item) => item.tenantSlug === tenantSlug && item.categoryId === id).length;
    if (productsCount > 0) {
      throw new Error('В категории есть товары — сначала удалите или перенесите их');
    }
    categories.splice(index, 1);
    persist();
    return { id, deleted: true };
  },

  /** Товары для админки: все, включая stop-list и скрытые. */
  async adminListProducts(tenantSlug: string): Promise<Product[]> {
    await simulateLatency(90);
    return products
      .filter((product) => product.tenantSlug === tenantSlug)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((product) => ({ ...product }));
  },

  /**
   * Деталь товара с группами модификаторов (parity с backend
   * GET /admin/menu/products/:id) — источник админ-списка групп.
   */
  async adminGetProduct(tenantSlug: string, id: string): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    await simulateLatency(60);
    const product = products.find((item) => item.id === id && item.tenantSlug === tenantSlug);
    if (!product) {
      throw new MockNotFoundError(`product:${id}`);
    }
    return {
      ...product,
      modifierGroups: findModifierGroups(product.modifierGroupIds).map((group) => ({ ...group })),
    };
  },

  async createProduct(tenantSlug: string, payload: ProductPayload): Promise<Product> {
    await simulateLatency();
    if (!categories.some((item) => item.id === payload.categoryId && item.tenantSlug === tenantSlug)) {
      throw new Error('Категория не найдена');
    }
    if (products.some((item) => item.tenantSlug === tenantSlug && item.slug === payload.slug)) {
      throw new Error(`Товар с slug "${payload.slug}" уже существует`);
    }
    assertOldPrice(payload.priceCents, payload.oldPriceCents);
    const product: Product = {
      id: `pr-${safeUUID().slice(0, 8)}`,
      tenantSlug,
      categoryId: payload.categoryId,
      slug: payload.slug,
      name: payload.name,
      description: payload.description ?? null,
      imageUrl: await resolvePayloadImageUrl(tenantSlug, payload),
      icon: payload.icon,
      basePrice: payload.priceCents,
      oldPrice: payload.oldPriceCents,
      preparationTimeMin: payload.preparationTimeMin,
      weightGrams: payload.weightGrams,
      calories: payload.calories,
      isActive: payload.isAvailable,
      isStopList: !payload.isAvailable,
      sortOrder: payload.sortOrder,
      modifierGroupIds: [],
      tags: payload.tags,
      updatedAt: new Date().toISOString(),
    };
    products.push(product);
    persist();
    return { ...product };
  },

  async updateProduct(tenantSlug: string, id: string, payload: ProductPayload): Promise<Product> {
    await simulateLatency();
    const product = products.find((item) => item.id === id && item.tenantSlug === tenantSlug);
    if (!product) {
      throw new MockNotFoundError(`product:${id}`);
    }
    if (product.slug !== payload.slug && products.some((item) => item.tenantSlug === tenantSlug && item.slug === payload.slug)) {
      throw new Error(`Товар с slug "${payload.slug}" уже существует`);
    }
    assertOldPrice(payload.priceCents, payload.oldPriceCents);
    product.categoryId = payload.categoryId;
    product.name = payload.name;
    product.slug = payload.slug;
    product.description = payload.description ?? null;
    product.imageUrl = await resolvePayloadImageUrl(tenantSlug, payload);
    product.icon = payload.icon;
    product.basePrice = payload.priceCents;
    product.oldPrice = payload.oldPriceCents;
    product.preparationTimeMin = payload.preparationTimeMin;
    product.weightGrams = payload.weightGrams;
    product.calories = payload.calories;
    product.isActive = payload.isAvailable;
    product.isStopList = !payload.isAvailable;
    product.sortOrder = payload.sortOrder;
    product.tags = payload.tags;
    product.updatedAt = new Date().toISOString();
    persist();
    return { ...product };
  },

  async deleteProduct(tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    await simulateLatency();
    const index = products.findIndex((item) => item.id === id && item.tenantSlug === tenantSlug);
    if (index < 0) {
      throw new MockNotFoundError(`product:${id}`);
    }
    // Каскад: группы модификаторов товара удаляются вместе с товаром (parity backend).
    const removedIds = new Set(products[index]!.modifierGroupIds);
    products.splice(index, 1);
    if (removedIds.size > 0) {
      for (let i = modifierGroups.length - 1; i >= 0; i -= 1) {
        if (removedIds.has(modifierGroups[i]!.id)) modifierGroups.splice(i, 1);
      }
    }
    persist();
    return { id, deleted: true };
  },

  async createModifier(productId: string, payload: ModifierPayload): Promise<ModifierGroup> {
    await simulateLatency();
    const product = products.find((item) => item.id === productId);
    if (!product) {
      throw new MockNotFoundError(`product:${productId}`);
    }
    const group: ModifierGroup = {
      id: `mg-${safeUUID().slice(0, 8)}`,
      tenantSlug: product.tenantSlug,
      name: payload.name,
      selectionType: payload.maxSelect === 1 ? 'single' : 'multiple',
      minSelections: payload.isRequired ? 1 : 0,
      maxSelections: payload.maxSelect,
      required: payload.isRequired,
      options: [],
    };
    modifierGroups.push(group);
    product.modifierGroupIds.push(group.id);
    product.updatedAt = new Date().toISOString();
    persist();
    return { ...group };
  },

  async updateModifier(modifierId: string, payload: ModifierPayload): Promise<ModifierGroup> {
    await simulateLatency();
    const group = modifierGroups.find((item) => item.id === modifierId);
    if (!group) {
      throw new MockNotFoundError(`modifier:${modifierId}`);
    }
    // Инвариант backend (B2): дефолтных опций не может быть больше maxSelect.
    const defaults = group.options.filter((option) => option.isDefault).length;
    if (defaults > payload.maxSelect) {
      throw new Error(`Дефолтных опций ${defaults} — не может быть больше maxSelect (${payload.maxSelect})`);
    }
    group.name = payload.name;
    group.required = payload.isRequired;
    group.maxSelections = payload.maxSelect;
    group.selectionType = payload.maxSelect === 1 ? 'single' : 'multiple';
    group.minSelections = payload.isRequired ? 1 : 0;
    persist();
    return { ...group };
  },

  async deleteModifier(modifierId: string): Promise<{ id: string; deleted: boolean }> {
    await simulateLatency();
    const index = modifierGroups.findIndex((item) => item.id === modifierId);
    if (index < 0) {
      throw new MockNotFoundError(`modifier:${modifierId}`);
    }
    modifierGroups.splice(index, 1);
    // Разрыв связи с товарами (parity: группы принадлежат товару).
    for (const product of products) {
      const pos = product.modifierGroupIds.indexOf(modifierId);
      if (pos >= 0) product.modifierGroupIds.splice(pos, 1);
    }
    persist();
    return { id: modifierId, deleted: true };
  },

  async createOption(modifierId: string, payload: ModifierOptionPayload): Promise<ModifierGroup> {
    await simulateLatency();
    const group = modifierGroups.find((item) => item.id === modifierId);
    if (!group) {
      throw new MockNotFoundError(`modifier:${modifierId}`);
    }
    if (payload.isDefault && group.options.filter((option) => option.isDefault).length >= group.maxSelections) {
      throw new Error(`Дефолтных опций не может быть больше ${group.maxSelections}`);
    }
    group.options.push({
      id: `mgo-${safeUUID().slice(0, 8)}`,
      name: payload.name,
      priceDelta: payload.priceDeltaCents,
      isDefault: payload.isDefault,
    });
    persist();
    return { ...group };
  },

  async updateOption(modifierId: string, optionId: string, payload: ModifierOptionPayload): Promise<ModifierGroup> {
    await simulateLatency();
    const group = modifierGroups.find((item) => item.id === modifierId);
    const option = group?.options.find((item) => item.id === optionId);
    if (!group || !option) {
      throw new MockNotFoundError(`modifier-option:${optionId}`);
    }
    if (payload.isDefault && !option.isDefault && group.options.filter((item) => item.isDefault).length >= group.maxSelections) {
      throw new Error(`Дефолтных опций не может быть больше ${group.maxSelections}`);
    }
    option.name = payload.name;
    option.priceDelta = payload.priceDeltaCents;
    option.isDefault = payload.isDefault;
    persist();
    return { ...group };
  },

  async deleteOption(modifierId: string, optionId: string): Promise<{ id: string; deleted: boolean }> {
    await simulateLatency();
    const group = modifierGroups.find((item) => item.id === modifierId);
    const index = group?.options.findIndex((item) => item.id === optionId) ?? -1;
    if (!group || index < 0) {
      throw new MockNotFoundError(`modifier-option:${optionId}`);
    }
    group.options.splice(index, 1);
    persist();
    return { id: optionId, deleted: true };
  },
};