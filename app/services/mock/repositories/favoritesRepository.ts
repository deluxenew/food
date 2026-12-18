/** Mock избранного (R1.4b): productId-ы в sessionStorage, карточки из mock-меню. */
import type { Favorite } from '../../../types/domains/auth';
import { products } from '../data/products';
import { MockNotFoundError, simulateLatency } from '../mockMode';

const KEY = 'mock-favorites';

function read(): string[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function write(ids: string[]): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(KEY, JSON.stringify(ids));
}

function toFavorite(id: string): Favorite | null {
  const product = products.find((item) => item.id === id);
  if (!product) return null;
  return {
    productId: product.id,
    name: product.name,
    slug: product.slug,
    imageUrl: product.imageUrl,
    basePrice: product.basePrice,
    createdAt: product.updatedAt,
  };
}

export const favoritesRepository = {
  async list(_tenantSlug: string): Promise<Favorite[]> {
    await simulateLatency(50);
    return read().flatMap((id) => {
      const favorite = toFavorite(id);
      return favorite ? [favorite] : [];
    });
  },

  async add(_tenantSlug: string, productId: string): Promise<{ productId: string; added: boolean }> {
    await simulateLatency();
    if (!toFavorite(productId)) throw new MockNotFoundError(`product:${productId}`);
    const ids = read();
    if (ids.includes(productId)) return { productId, added: false };
    ids.push(productId);
    write(ids);
    return { productId, added: true };
  },

  async remove(_tenantSlug: string, productId: string): Promise<{ productId: string; deleted: boolean }> {
    await simulateLatency();
    const ids = read();
    if (!ids.includes(productId)) throw new MockNotFoundError(`favorite:${productId}`);
    write(ids.filter((id) => id !== productId));
    return { productId, deleted: true };
  },
};
