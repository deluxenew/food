/** Избранное клиента: tenant-scoped, сброс при смене тенанта/сессии (R1.4c). */
import { defineStore } from 'pinia';
import { favoritesApi } from '../services/api/endpoints/favorites';
import { useAuthStore } from './auth';
import type { Favorite } from '../types/domains/auth';
import type { Product } from '../types/domains/menu';

interface FavoritesState {
  items: Favorite[];
  loadedFor: string | null;
  loading: boolean;
}

// Двухшаговое объявление: mlly (автоимпорты Nuxt) при `export const ... =
// defineStore({ ... })` ошибочно вычитывает `actions` как второй export —
// отсюда предупреждение Duplicated imports "actions" (R1.4c).
const favoritesStore = defineStore('favorites', {
  state: (): FavoritesState => ({ items: [], loadedFor: null, loading: false }),

  actions: {
    reset(): void {
      this.items = [];
      this.loadedFor = null;
      this.loading = false;
    },

    sessionKey(): string {
      const auth = useAuthStore();
      return `${auth.user?.id ?? 'anon'}:${auth.user?.tenantSlug ?? 'none'}`;
    },

    ensureSession(): void {
      const key = this.sessionKey();
      if (this.loadedFor !== key) this.reset();
      this.loadedFor = key;
    },

    has(productId: string): boolean {
      return this.items.some((item) => item.productId === productId);
    },

    async load(tenantSlug: string): Promise<Favorite[]> {
      this.ensureSession();
      this.loading = true;
      try {
        this.items = await favoritesApi.list(tenantSlug);
        return this.items;
      } finally {
        this.loading = false;
      }
    },

    async add(tenantSlug: string, productId: string): Promise<void> {
      const { added } = await favoritesApi.add(tenantSlug, productId);
      if (added) await this.load(tenantSlug);
    },

    async remove(tenantSlug: string, productId: string): Promise<void> {
      await favoritesApi.remove(tenantSlug, productId);
      this.items = this.items.filter((item) => item.productId !== productId);
    },

    /** Оптимистичный toggle: при ошибке состояние откатывается (R1.4c). */
    async toggle(tenantSlug: string, product: Product): Promise<boolean> {
      const productId = product.id;
      const wasFavorite = this.has(productId);
      const snapshot: Favorite = {
        productId,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        basePrice: product.basePrice,
        createdAt: new Date().toISOString(),
      };
      // Оптимистически отражаем новое состояние до ответа API.
      if (wasFavorite) this.items = this.items.filter((item) => item.productId !== productId);
      else this.items.push(snapshot);
      try {
        if (wasFavorite) await favoritesApi.remove(tenantSlug, productId);
        else await favoritesApi.add(tenantSlug, productId);
        return !wasFavorite;
      } catch (error) {
        // Откат оптимистичного изменения.
        this.items = wasFavorite
          ? [...this.items, snapshot]
          : this.items.filter((item) => item.productId !== productId);
        throw error;
      }
    },
  },
});

export const useFavoritesStore = favoritesStore;
