/** Mock-репозиторий меню: категории, товары, модификаторы. */

import type { Category, ModifierGroup, Product, ProductFilters } from '../../../types/domains/menu';
import { categories } from '../data/categories';
import { findModifierGroups, modifierGroups, products } from '../data/products';
import { MockNotFoundError, simulateLatency } from '../mockMode';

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

export const menuRepository = {
  async getCategories(tenantSlug: string): Promise<Category[]> {
    await simulateLatency(60);
    return categories
      .filter((category) => category.tenantSlug === tenantSlug && category.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getProducts(tenantSlug: string, filters?: Partial<ProductFilters>): Promise<Product[]> {
    await simulateLatency(90);
    return products
      .filter((product) => product.tenantSlug === tenantSlug)
      .filter((product) => applyFilters(product, filters))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async getProductBySlug(tenantSlug: string, slug: string): Promise<Product> {
    await simulateLatency(60);
    const product = products.find(
      (item) => item.tenantSlug === tenantSlug && item.slug === slug,
    );
    if (!product) {
      throw new MockNotFoundError(`product:${slug}`);
    }
    return product;
  },

  async getModifierGroups(tenantSlug: string): Promise<ModifierGroup[]> {
    await simulateLatency(40);
    return modifierGroups.filter((group) => group.tenantSlug === tenantSlug);
  },

  async getProductWithModifiers(tenantSlug: string, slug: string): Promise<Product & { modifierGroups: ModifierGroup[] }> {
    const product = await this.getProductBySlug(tenantSlug, slug);
    return { ...product, modifierGroups: findModifierGroups(product.modifierGroupIds) };
  },

  async toggleStopList(productId: string, isStopList: boolean): Promise<Product> {
    await simulateLatency();
    const product = products.find((item) => item.id === productId);
    if (!product) {
      throw new MockNotFoundError(`product:${productId}`);
    }
    product.isStopList = isStopList;
    return { ...product };
  },
};