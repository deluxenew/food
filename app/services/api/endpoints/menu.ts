/** Menu API. */

import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { menuRepository } from '../../mock/repositories/menuRepository';
import type { Category, ModifierGroup, Product, ProductFilters } from '../../../types/domains/menu';

export const menuApi = {
  async getCategories(tenantSlug: string): Promise<Category[]> {
    if (isMockMode()) return menuRepository.getCategories(tenantSlug);
    return apiFetch<Category[]>('/menu/categories', { tenantSlug });
  },

  async getProducts(tenantSlug: string, filters?: Partial<ProductFilters>): Promise<Product[]> {
    if (isMockMode()) return menuRepository.getProducts(tenantSlug, filters);
    return apiFetch<Product[]>('/menu/products', {
      tenantSlug,
      query: {
        categoryId: filters?.categoryId ?? undefined,
        search: filters?.search || undefined,
        onlyAvailable: filters?.onlyAvailable || undefined,
        maxPrice: filters?.maxPrice ?? undefined,
      },
    });
  },

  async getProductBySlug(tenantSlug: string, slug: string): Promise<Product> {
    if (isMockMode()) return menuRepository.getProductBySlug(tenantSlug, slug);
    return apiFetch<Product>(`/menu/products/${encodeURIComponent(slug)}`, { tenantSlug });
  },

  async getProductWithModifiers(
    tenantSlug: string,
    slug: string,
  ): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    if (isMockMode()) return menuRepository.getProductWithModifiers(tenantSlug, slug);
    return apiFetch<Product & { modifierGroups: ModifierGroup[] }>(
      `/menu/products/${encodeURIComponent(slug)}?expand=modifiers`,
      { tenantSlug },
    );
  },

  async getModifierGroups(tenantSlug: string): Promise<ModifierGroup[]> {
    if (isMockMode()) return menuRepository.getModifierGroups(tenantSlug);
    return apiFetch<ModifierGroup[]>('/menu/modifiers', { tenantSlug });
  },

  async toggleStopList(productId: string, isStopList: boolean): Promise<Product> {
    if (isMockMode()) return menuRepository.toggleStopList(productId, isStopList);
    return apiFetch<Product>(`/menu/products/${encodeURIComponent(productId)}/stop-list`, {
      method: 'PATCH',
      body: { isStopList },
    });
  },
};