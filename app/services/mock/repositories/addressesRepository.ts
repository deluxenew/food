/** Mock адресной книги (R1.4b): до 10 адресов, sessionStorage. */
import type { Address } from '../../../types/domains/auth';
import { MockNotFoundError, simulateLatency } from '../mockMode';
import type { AddressInput } from '../../api/endpoints/addresses';

const KEY = 'mock-addresses';
const MAX = 10;

function read(): Address[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Address[]) : [];
  } catch {
    return [];
  }
}

function write(addresses: Address[]): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(KEY, JSON.stringify(addresses));
}

function copy(input: AddressInput): Address {
  return {
    id: `addr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    label: input.label.trim(),
    text: input.text.trim(),
    ...(typeof input.lat === 'number' ? { lat: input.lat } : {}),
    ...(typeof input.lon === 'number' ? { lon: input.lon } : {}),
  };
}

export const addressesRepository = {
  async list(_tenantSlug: string): Promise<Address[]> {
    await simulateLatency(50);
    return read().map((item) => ({ ...item }));
  },

  async add(_tenantSlug: string, input: AddressInput): Promise<Address> {
    await simulateLatency();
    const addresses = read();
    if (addresses.length >= MAX) throw new Error(`Максимум ${MAX} адресов`);
    const created = copy(input);
    addresses.push(created);
    write(addresses);
    return { ...created };
  },

  async update(_tenantSlug: string, id: string, input: AddressInput): Promise<Address> {
    await simulateLatency();
    const addresses = read();
    const index = addresses.findIndex((address) => address.id === id);
    if (index < 0) throw new MockNotFoundError(`address:${id}`);
    const updated: Address = {
      ...copy(input),
      id,
    };
    addresses[index] = updated;
    write(addresses);
    return { ...updated };
  },

  async remove(_tenantSlug: string, id: string): Promise<{ id: string; deleted: boolean }> {
    await simulateLatency();
    const addresses = read();
    if (!addresses.some((address) => address.id === id)) throw new MockNotFoundError(`address:${id}`);
    write(addresses.filter((address) => address.id !== id));
    return { id, deleted: true };
  },
};
