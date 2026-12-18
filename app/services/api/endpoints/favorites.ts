/** Избранное клиента (R1.4b): mock-паритет /client/favorites. */
import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { favoritesRepository } from '../../mock/repositories/favoritesRepository';
import type { Favorite } from '../../../types/domains/auth';

export const favoritesApi = {
  async list(tenantSlug: string): Promise<Favorite[]> {
    if (isMockMode()) return favoritesRepository.list(tenantSlug);
    return apiFetch<Favorite[]>('/client/favorites', { tenantSlug });
  },

  async add(tenantSlug: string, productId: string): Promise<{ productId: string; added: boolean }> {
    if (isMockMode()) return favoritesRepository.add(tenantSlug, productId);
    return apiFetch<{ productId: string; added: boolean }>('/client/favorites', {
      tenantSlug,
      method: 'POST',
      body: { productId },
    });
  },

  async remove(tenantSlug: string, productId: string): Promise<{ productId: string; deleted: boolean }> {
    if (isMockMode()) return favoritesRepository.remove(tenantSlug, productId);
    return apiFetch<{ productId: string; deleted: boolean }>(`/client/favorites/${encodeURIComponent(productId)}`, {
      tenantSlug,
      method: 'DELETE',
    });
  },
};
