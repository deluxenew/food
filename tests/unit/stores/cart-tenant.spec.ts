import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { emptyCartState, useCartStore } from '../../../app/stores/cart';
import {
  cartStorageKey,
  isPersistedCartState,
  migrateLegacyCart,
  readCart,
  switchTenantCart,
  writeCart,
} from '../../../app/services/cart-persistence';

/** In-memory Storage — мок localStorage для node-окружения Vitest. */
class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

describe('cart persistence (per-tenant)', () => {
  let storage: MemoryStorage;

  beforeEach(() => {
    storage = new MemoryStorage();
    setActivePinia(createPinia());
  });

  it('ключ зависит от тенанта; null — псевдоним __none__', () => {
    expect(cartStorageKey('demo-shaurma')).toBe('cart:v1:demo-shaurma');
    expect(cartStorageKey(null)).toBe('cart:v1:__none__');
  });

  it('write/read round-trip в рамках своего тенанта', () => {
    const cart = useCartStore();
    cart.addItem({ productId: 'p1', name: 'Шаурма', basePrice: 25000 });
    writeCart(storage, 'demo-shaurma', cart.$state);

    expect(readCart(storage, 'demo-shaurma')).toEqual(cart.$state);
    expect(readCart(storage, 'costroma-grill')).toBeNull();
  });

  it('isPersistedCartState отбраковывает мусор', () => {
    expect(isPersistedCartState(null)).toBe(false);
    expect(isPersistedCartState({ items: 'не массив' })).toBe(false);
    expect(isPersistedCartState({ items: [], channel: 'pickup', promoRate: 0, deliveryFee: 0 })).toBe(true);
  });

  it('readCart удаляет битую запись', () => {
    storage.setItem('cart:v1:demo-shaurma', '{сломанный json');
    expect(readCart(storage, 'demo-shaurma')).toBeNull();
    expect(storage.getItem('cart:v1:demo-shaurma')).toBeNull();
  });

  it('миграция старого ключа cart:v1 перекладывает в per-tenant ключ', () => {
    const state = {
      items: [
        {
          lineId: 'line-1',
          productId: 'p1',
          name: 'Шаурма',
          slug: 'shaurma',
          quantity: 1,
          unitPrice: 25000,
          imageUrl: null,
          modifiers: [],
          note: null,
        },
      ],
      channel: 'pickup' as const,
      promoCode: null,
      promoRate: 0,
      deliveryFee: 0,
    };
    storage.setItem('cart:v1', JSON.stringify({ tenantSlug: 'demo-shaurma', state }));

    migrateLegacyCart(storage);

    expect(storage.getItem('cart:v1')).toBeNull();
    expect(readCart(storage, 'demo-shaurma')).toEqual(state);
  });

  it('битый старый ключ удаляется без записи', () => {
    storage.setItem('cart:v1', 'не json');
    migrateLegacyCart(storage);
    expect(storage.getItem('cart:v1')).toBeNull();
  });

  it('смена тенанта A→B→A: корзина изолирована, позиции возвращаются', () => {
    const cart = useCartStore();

    // Тенант A: добавили товар, сохранили.
    cart.addItem({ productId: 'p1', name: 'Шаурма A', basePrice: 25000 });
    writeCart(storage, 'tenant-a', cart.$state);

    // Переключение A→B: состояние A сохраняется под своим ключом,
    // у B сохранённого нет → корзина чистая.
    const first = switchTenantCart(storage, 'tenant-a', 'tenant-b', cart.$state);
    cart.$patch(first ?? emptyCartState());
    expect(cart.isEmpty).toBe(true);
    expect(readCart(storage, 'tenant-b')).toBeNull();

    // В тенанте B добавили свой товар (сохранили под ключом B).
    cart.addItem({ productId: 'p9', name: 'Шаурма B', basePrice: 30000 });
    writeCart(storage, 'tenant-b', cart.$state);

    // Переключение B→A: позиции A восстановлены, чужих (B) нет.
    const second = switchTenantCart(storage, 'tenant-b', 'tenant-a', cart.$state);
    cart.$patch(second ?? emptyCartState());
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.name).toBe('Шаурма A');

    // Возвращаемся в B — товар B на месте, позиций A нет.
    const third = switchTenantCart(storage, 'tenant-a', 'tenant-b', cart.$state);
    cart.$patch(third ?? emptyCartState());
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]?.name).toBe('Шаурма B');
  });
});
