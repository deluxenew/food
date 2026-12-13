/**
 * Menu API. Real-режим: публичный GET /menu отдаёт категории с вложенными
 * товарами и группами модификаторов; все выборки строятся клиентски.
 * Admin-мутация стоп-листа: PUT /admin/menu/products/:id/availability.
 */

import { apiFetch } from '../http';
import { flattenPublicMenu, mapMenuCategory, mapProductRow } from '../mappers';
import type { BackendMenuCategory } from '../backend-types';
import { isMockMode } from '../../mock/mockMode';
import { menuRepository } from '../../mock/repositories/menuRepository';
import type { Category, ModifierGroup, Product, ProductFilters, ProductWithModifiers } from '../../../types/domains/menu';

function notFound(slug: string): Error {
  return new Error(`Товар "${slug}" не найден`);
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
    const categories = await apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug });
    return categories.map((category) => mapMenuCategory(category, tenantSlug));
  },

  async getProducts(tenantSlug: string, filters?: Partial<ProductFilters>): Promise<Product[]> {
    if (isMockMode()) return menuRepository.getProducts(tenantSlug, filters);
    const categories = await apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug });
    return applyFilters(flattenPublicMenu(categories, tenantSlug), filters);
  },

  async getProductBySlug(tenantSlug: string, slug: string): Promise<Product> {
    if (isMockMode()) return menuRepository.getProductBySlug(tenantSlug, slug);
    const categories = await apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug });
    const product = flattenPublicMenu(categories, tenantSlug).find((entry) => entry.slug === slug);
    if (!product) throw notFound(slug);
    return product;
  },

  async getProductWithModifiers(tenantSlug: string, slug: string): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    if (isMockMode()) return menuRepository.getProductWithModifiers(tenantSlug, slug);
    const categories = await apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug });
    const product = flattenPublicMenu(categories, tenantSlug).find((entry) => entry.slug === slug);
    if (!product) throw notFound(slug);
    return product;
  },

  async getModifierGroups(tenantSlug: string): Promise<ModifierGroup[]> {
    if (isMockMode()) return menuRepository.getModifierGroups(tenantSlug);
    const categories = await apiFetch<BackendMenuCategory[]>('/menu', { tenantSlug });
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
    return mapProductRow(row, tenantSlug);
  },
};