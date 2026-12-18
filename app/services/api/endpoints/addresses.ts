/** Адресная книга клиента (R1.4b): mock-паритет /client/addresses. */
import { apiFetch } from '../http';
import { isMockMode } from '../../mock/mockMode';
import { addressesRepository } from '../../mock/repositories/addressesRepository';
import type { Address } from '../../../types/domains/auth';

export type AddressInput = Omit<Address, 'id'>;

export const addressesApi = {
  async list(tenantSlug: string): Promise<Address[]> {
    if (isMockMode()) return addressesRepository.list(tenantSlug);
    return apiFetch<Address[]>('/client/addresses', { tenantSlug });
  },

  async add(tenantSlug: string, input: AddressInput): Promise<Address> {
    if (isMockMode()) return addressesRepository.add(tenantSlug, input);
    return apiFetch<Address>('/client/addresses', { tenantSlug, method: 'POST', body: { ...input } });
  },

  async update(tenantSlug: string, id: string, input: AddressInput): Promise<Address> {
    if (isMockMode()) return addressesRepository.update(tenantSlug, id, input);
    return apiFetch<Address>(`/client/addresses/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'PATCH',
      body: { ...input },
    });
  },

  async remove(tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    if (isMockMode()) return addressesRepository.remove(tenantSlug, id);
    return apiFetch<{ id: string; deleted: boolean }>(`/client/addresses/${encodeURIComponent(id)}`, {
      tenantSlug,
      method: 'DELETE',
    });
  },
};
