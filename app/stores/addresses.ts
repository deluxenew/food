/** Адресная книга клиента: tenant-scoped, сброс при смене тенанта/сессии (R1.4c). */
import { defineStore } from 'pinia';
import { addressesApi, type AddressInput } from '../services/api/endpoints/addresses';
import { useAuthStore } from './auth';
import type { Address } from '../types/domains/auth';

interface AddressesState {
  items: Address[];
  loadedFor: string | null;
  loading: boolean;
}

// Двухшаговое объявление: mlly (автоимпорты Nuxt) при `export const ... =
// defineStore({ ... })` ошибочно вычитывает `actions` как второй export —
// отсюда предупреждение Duplicated imports "actions" (R1.4c).
const addressesStore = defineStore('addresses', {
  state: (): AddressesState => ({ items: [], loadedFor: null, loading: false }),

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

    async load(tenantSlug: string): Promise<Address[]> {
      this.ensureSession();
      this.loading = true;
      try {
        this.items = await addressesApi.list(tenantSlug);
        return this.items;
      } finally {
        this.loading = false;
      }
    },

    async add(tenantSlug: string, input: AddressInput): Promise<Address> {
      const created = await addressesApi.add(tenantSlug, input);
      this.ensureSession();
      this.items.push(created);
      return created;
    },

    async update(tenantSlug: string, id: string, input: AddressInput): Promise<Address> {
      const updated = await addressesApi.update(tenantSlug, id, input);
      this.items = this.items.map((item) => (item.id === id ? updated : item));
      return updated;
    },

    async remove(tenantSlug: string, id: string): Promise<void> {
      await addressesApi.remove(tenantSlug, id);
      this.items = this.items.filter((item) => item.id !== id);
    },
  },
});

export const useAddressesStore = addressesStore;
