import { beforeEach, describe, expect, it, vi } from 'vitest';
import { favoritesRepository } from '../../../app/services/mock/repositories/favoritesRepository';
import { addressesRepository } from '../../../app/services/mock/repositories/addressesRepository';
import { products } from '../../../app/services/mock/data/products';

/** R1.4c: mock-паритет избранного и адресной книги. */
const store = new Map<string, string>();
vi.stubGlobal('sessionStorage', {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => void store.set(key, String(value)),
});

async function expectMockError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as Error & { status?: number };
  }
  throw new Error('Ожидалась ошибка mock-репозитория');
}

beforeEach(() => store.clear());

describe('favoritesRepository (R1.4c mock)', () => {
  it('add идемпотентен, list несёт карточку товара, remove', async () => {
    const product = products[0]!;
    expect((await favoritesRepository.add('demo-shaurma', product.id)).added).toBe(true);
    expect((await favoritesRepository.add('demo-shaurma', product.id)).added).toBe(false);
    const list = await favoritesRepository.list('demo-shaurma');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ productId: product.id, name: product.name, basePrice: product.basePrice });
    expect((await favoritesRepository.remove('demo-shaurma', product.id)).deleted).toBe(true);
    expect(await favoritesRepository.list('demo-shaurma')).toEqual([]);
  });

  it('несуществующий товар → MockNotFoundError', async () => {
    expect((await expectMockError(favoritesRepository.add('demo-shaurma', 'gone'))).name).toBe('MockNotFoundError');
  });
});

describe('addressesRepository (R1.4c mock)', () => {
  it('CRUD + лимит 10', async () => {
    const created = await addressesRepository.add('demo-shaurma', { label: 'Дом', text: 'ул. Ленина, 10' });
    expect(created.id).toBeTruthy();
    expect((await addressesRepository.list('demo-shaurma'))).toHaveLength(1);
    const updated = await addressesRepository.update('demo-shaurma', created.id, { label: 'Работа', text: 'пр. Победы, 3' });
    expect(updated).toMatchObject({ id: created.id, label: 'Работа' });

    for (let i = 0; i < 9; i++) {
      await addressesRepository.add('demo-shaurma', { label: `A${i}`, text: `street ${i}` });
    }
    expect((await expectMockError(addressesRepository.add('demo-shaurma', { label: 'over', text: 'over' }))).message).toContain('Максимум 10');

    expect((await addressesRepository.remove('demo-shaurma', created.id)).deleted).toBe(true);
    expect((await expectMockError(addressesRepository.remove('demo-shaurma', created.id))).name).toBe('MockNotFoundError');
  });
});
