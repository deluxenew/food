/**
 * Menu API. Real-режим: публичный GET /menu отдаёт категории с вложенными
 * товарами и группами модификаторов; все выборки строятся клиентски.
 * Admin-мутация стоп-листа: PUT /admin/menu/products/:id/availability.
 */

import { apiFetch } from '../http';
import {
  categoryPayloadToBody,
  flattenPublicMenu,
  mapAdminCategoryRow,
  mapAdminModifierRow,
  mapAdminProductDetailRow,
  mapAdminProductRow,
  mapMenuCategory,
  mapProductRow,
  modifierOptionPayloadToBody,
  modifierPayloadToBody,
  productPayloadToBody,
} from '../mappers';
import type {
  BackendAdminCategoryRow,
  BackendAdminModifierRow,
  BackendAdminProductDetailRow,
  BackendAdminProductRow,
  BackendMenuCategory,
} from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { menuRepository } from '../../mock/repositories/menuRepository';
import type {
  Category,
  CategoryPayload,
  ModifierGroup,
  ModifierOptionPayload,
  ModifierPayload,
  Product,
  ProductFilters,
  ProductPayload,
  ProductWithModifiers,
} from '../../../types/domains/menu';

function notFound(slug: string): Error {
  return new Error(`Товар "${slug}" не найден`);
}

/**
 * P2-3: кэш сырого ответа GET /menu — TTL 30 секунд + дедуп параллельных
 * запросов (in-flight). Все выборки строятся из одного ответа, поэтому
 * кэшируем именно его. Мутации (стоп-лист) инвалидируют запись тенанта.
 */
const MENU_CACHE_TTL_MS = 30_000;

interface MenuCacheEntry {
  value: BackendMenuCategory[];
  expiresAt: number;
}

const menuCache = new Map<string, MenuCacheEntry>();
const menuInflight = new Map<string, Promise<BackendMenuCategory[]>>();

/** Сбросить кэш тенанта (после админ-мутаций). */
export function invalidateMenuCache(tenantSlug: string): void {
  menuCache.delete(tenantSlug);
}

async function fetchMenuRows(tenantSlug: string): Promise<BackendMenuCategory[]> {
  const hit = menuCache.get(tenantSlug);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const pending = menuInflight.get(tenantSlug);
  if (pending) return pending;

  const promise = apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug })
    .then((rows) => {
      menuCache.set(tenantSlug, { value: rows, expiresAt: Date.now() + MENU_CACHE_TTL_MS });
      return rows;
    })
    .finally(() => {
      menuInflight.delete(tenantSlug);
    });
  menuInflight.set(tenantSlug, promise);
  return promise;
}

function applyFilters(products: ProductWithModifiers[], filters?: Partial<ProductFilters>): Product[] {
  return products.filter((product) => {
    if (filters?.categoryId && product.categoryId !== filters.categoryId) return false;
    if (filters?.maxPrice !== undefined && filters.maxPrice !== null && product.basePrice > filters.maxPrice) return false;
    if (filters?.onlyAvailable && !product.isActive) return false;
    if (filters?.search) {
      const needle = filters.search.toLowerCase();
      const haystack = `${product.name} ${product.description ?? ''}`.toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });
}

export const menuApi = {
  async getCategories(tenantSlug: string): Promise<Category[]> {
    if (isMockMode()) return menuRepository.getCategories(tenantSlug);
    const categories = await fetchMenuRows(tenantSlug);
    return categories.map((category) => mapMenuCategory(category, tenantSlug));
  },

  async getProducts(tenantSlug: string, filters?: Partial<ProductFilters>): Promise<Product[]> {
    if (isMockMode()) return menuRepository.getProducts(tenantSlug, filters);
    const categories = await fetchMenuRows(tenantSlug);
    return applyFilters(flattenPublicMenu(categories, tenantSlug), filters);
  },

  async getProductBySlug(tenantSlug: string, slug: string): Promise<Product> {
    if (isMockMode()) return menuRepository.getProductBySlug(tenantSlug, slug);
    const categories = await fetchMenuRows(tenantSlug);
    const product = flattenPublicMenu(categories, tenantSlug).find((entry) => entry.slug === slug);
    if (!product) throw notFound(slug);
    return product;
  },

  async getProductWithModifiers(tenantSlug: string, slug: string): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    if (isMockMode()) return menuRepository.getProductWithModifiers(tenantSlug, slug);
    const categories = await fetchMenuRows(tenantSlug);
    const product = flattenPublicMenu(categories, tenantSlug).find((entry) => entry.slug === slug);
    if (!product) throw notFound(slug);
    return product;
  },

  async getModifierGroups(tenantSlug: string): Promise<ModifierGroup[]> {
    if (isMockMode()) return menuRepository.getModifierGroups(tenantSlug);
    const categories = await fetchMenuRows(tenantSlug);
    const groups = new Map<string, ModifierGroup>();
    for (const product of flattenPublicMenu(categories, tenantSlug)) {
      for (const group of product.modifierGroups) groups.set(group.id, group);
    }
    return [...groups.values()];
  },

  /**
   * @param tenantSlug — обязателен: без него заголовок X-Tenant-Slug не уходит
   * и backend не понимает, о каком тенанте стоп-лист.
   */
  async toggleStopList(productId: string, isStopList: boolean, tenantSlug: string): Promise<Product> {
    if (isMockMode()) return menuRepository.toggleStopList(productId, isStopList);
    // Стоп-лист фронтенда = инверсия доступности backend.
    const row = await apiFetch<Record<string, unknown>>(
      `/admin/menu/products/${encodeURIComponent(productId)}/availability`,
      { tenantSlug, method: 'PUT', body: { isAvailable: !isStopList } },
    );
    // Мутация меняет меню — сбрасываем кэш тенанта, чтобы чтение не отдало старое.
    invalidateMenuCache(tenantSlug);
    return mapProductRow(row, tenantSlug);
  },

  /* ------------------------------ admin-CRUD ------------------------------
   * Каждая мутация инвалидирует кэш витрины (GET /menu), чтобы изменения
   * появились на сайте без ожидания TTL. 409 (дубль slug / категория с
   * товарами) нормализуется в ApiError с русским message на backend.
   */

  async adminListCategories(tenantSlug: string): Promise<Category[]> {
    if (isMockMode()) return menuRepository.adminListCategories(tenantSlug);
    const rows = await apiFetch<BackendAdminCategoryRow[]>('/admin/menu/categories', { tenantSlug });
    return rows.map((row) => mapAdminCategoryRow(row, tenantSlug));
  },

  async adminCreateCategory(tenantSlug: string, payload: CategoryPayload): Promise<Category> {
    if (isMockMode()) return menuRepository.createCategory(tenantSlug, payload);
    const row = await apiFetch<BackendAdminCategoryRow>('/admin/menu/categories', {
      tenantSlug,
      method: 'POST',
      body: categoryPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminCategoryRow(row, tenantSlug);
  },

  async adminUpdateCategory(tenantSlug: string, id: string, payload: CategoryPayload): Promise<Category> {
    if (isMockMode()) return menuRepository.updateCategory(tenantSlug, id, payload);
    const row = await apiFetch<BackendAdminCategoryRow>(`/admin/menu/categories/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'PATCH',
      body: categoryPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminCategoryRow(row, tenantSlug);
  },

  /** 409 при живых товарах категории (backend: details.productsCount). */
  async adminDeleteCategory(tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    if (isMockMode()) return menuRepository.deleteCategory(tenantSlug, id);
    const result = await apiFetch<{ id: string; deleted: boolean }>(`/admin/menu/categories/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'DELETE',
    });
    invalidateMenuCache(tenantSlug);
    return result;
  },

  async adminListProducts(tenantSlug: string): Promise<Product[]> {
    if (isMockMode()) return menuRepository.adminListProducts(tenantSlug);
    const rows = await apiFetch<BackendAdminProductRow[]>('/admin/menu/products', { tenantSlug });
    return rows.map((row) => mapAdminProductRow(row, tenantSlug));
  },

  /**
   * Деталь товара с модификаторами (GET /admin/menu/products/:id). Источник
   * админ-списка групп модификаторов: витрина (GET /menu) не отдаёт товары
   * stop-list, поэтому их группы пришлось бы собрать именно отсюда.
   */
  async adminGetProduct(tenantSlug: string, id: string): Promise<ProductWithModifiers> {
    if (isMockMode()) return menuRepository.adminGetProduct(tenantSlug, id);
    const row = await apiFetch<BackendAdminProductDetailRow>(`/admin/menu/products/${encodeURIComponent(id)}`, { tenantSlug });
    return mapAdminProductDetailRow(row, tenantSlug);
  },

  async adminCreateProduct(tenantSlug: string, payload: ProductPayload): Promise<Product> {
    if (isMockMode()) return menuRepository.createProduct(tenantSlug, payload);
    const row = await apiFetch<BackendAdminProductRow>('/admin/menu/products', {
      tenantSlug,
      method: 'POST',
      body: productPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminProductRow(row, tenantSlug);
  },

  async adminUpdateProduct(tenantSlug: string, id: string, payload: ProductPayload): Promise<Product> {
    if (isMockMode()) return menuRepository.updateProduct(tenantSlug, id, payload);
    const row = await apiFetch<BackendAdminProductRow>(`/admin/menu/products/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'PATCH',
      body: productPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminProductRow(row, tenantSlug);
  },

  async adminDeleteProduct(tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    if (isMockMode()) return menuRepository.deleteProduct(tenantSlug, id);
    const result = await apiFetch<{ id: string; deleted: boolean }>(`/admin/menu/products/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'DELETE',
    });
    invalidateMenuCache(tenantSlug);
    return result;
  },

  /** Фото товара: multipart → абсолютный URL (mock — data URL). */
  async adminUploadPhoto(tenantSlug: string, file: File): Promise<string> {
    if (isMockMode()) return menuRepository.uploadPhoto(file);
    const form = new FormData();
    form.append('file', file);
    const result = await apiFetch<{ url: string }>('/admin/menu/uploads', {
      tenantSlug,
      method: 'POST',
      body: form,
    });
    return result.url;
  },

  async adminCreateModifier(tenantSlug: string, productId: string, payload: ModifierPayload): Promise<ModifierGroup> {
    if (isMockMode()) return menuRepository.createModifier(productId, payload);
    const row = await apiFetch<BackendAdminModifierRow>(`/admin/menu/products/${encodeURIComponent(productId)}/modifiers`, {
      tenantSlug,
      method: 'POST',
      body: modifierPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminModifierRow(row, tenantSlug);
  },

  async adminUpdateModifier(tenantSlug: string, modifierId: string, payload: ModifierPayload): Promise<ModifierGroup> {
    if (isMockMode()) return menuRepository.updateModifier(modifierId, payload);
    const row = await apiFetch<BackendAdminModifierRow>(`/admin/menu/modifiers/${encodeURIComponent(modifierId)}`, {
      tenantSlug,
      method: 'PATCH',
      body: modifierPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminModifierRow(row, tenantSlug);
  },

  async adminDeleteModifier(tenantSlug: string, modifierId: string): Promise<{ id: string; deleted: boolean }> {
    if (isMockMode()) return menuRepository.deleteModifier(modifierId);
    const result = await apiFetch<{ id: string; deleted: boolean }>(`/admin/menu/modifiers/${encodeURIComponent(modifierId)}`, {
      tenantSlug,
      method: 'DELETE',
    });
    invalidateMenuCache(tenantSlug);
    return result;
  },

  async adminCreateOption(tenantSlug: string, modifierId: string, payload: ModifierOptionPayload): Promise<ModifierGroup> {
    if (isMockMode()) return menuRepository.createOption(modifierId, payload);
    const row = await apiFetch<BackendAdminModifierRow>(`/admin/menu/modifiers/${encodeURIComponent(modifierId)}/options`, {
      tenantSlug,
      method: 'POST',
      body: modifierOptionPayloadToBody(payload),
    });
    invalidateMenuCache(tenantSlug);
    return mapAdminModifierRow(row, tenantSlug);
  },

  async adminUpdateOption(tenantSlug: string, modifierId: string, optionId: string, payload: ModifierOptionPayload): Promise<ModifierGroup> {
    if (isMockMode()) return menuRepository.updateOption(modifierId, optionId, payload);
    const row = await apiFetch<BackendAdminModifierRow>(
      `/admin/menu/modifiers/${encodeURIComponent(modifierId)}/options/${encodeURIComponent(optionId)}`,
      { tenantSlug, method: 'PATCH', body: modifierOptionPayloadToBody(payload) },
    );
    invalidateMenuCache(tenantSlug);
    return mapAdminModifierRow(row, tenantSlug);
  },

  async adminDeleteOption(tenantSlug: string, modifierId: string, optionId: string): Promise<{ id: string; deleted: boolean }> {
    if (isMockMode()) return menuRepository.deleteOption(modifierId, optionId);
    const result = await apiFetch<{ id: string; deleted: boolean }>(
      `/admin/menu/modifiers/${encodeURIComponent(modifierId)}/options/${encodeURIComponent(optionId)}`,
      { tenantSlug, method: 'DELETE' },
    );
    invalidateMenuCache(tenantSlug);
    return result;
  },
};