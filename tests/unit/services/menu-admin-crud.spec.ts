import { describe, expect, it, vi } from 'vitest';
import { menuRepository } from '../../../app/services/mock/repositories/menuRepository';

// Задержки не нужны (иначе тесты ползают); MockNotFoundError сохраняем.
vi.mock('../../../app/services/mock/mockMode', () => ({
  isMockMode: () => true,
  simulateLatency: async () => {},
  MockNotFoundError: class MockNotFoundError extends Error {
    constructor(resource: string) {
      super(`Mock resource not found: ${resource}`);
      this.name = 'MockNotFoundError';
    }
  },
}));

/**
 * Mock-CRUD паритет с backend-контрактом админ-меню:
 * дубль slug → ошибка (backend 409), удаление категории с товарами → ошибка,
 * товар создаётся в существующей категории, модификатор привязан к товару.
 */
const SLUG = 'demo-shaurma';

describe('admin categories (mock)', () => {
  it('создание → видно в списке, обновление меняет поля', async () => {
    const created = await menuRepository.createCategory(SLUG, {
      name: 'Desserts',
      slug: 'desserts',
      description: null,
      sortOrder: 10,
      isActive: true,
      icon: 'fluent-emoji:jar',
    });
    expect(created.id).toBeTruthy();
    expect(created.tenantSlug).toBe(SLUG);
    expect(created.icon).toBe('fluent-emoji:jar');

    const updated = await menuRepository.updateCategory(SLUG, created.id, {
      name: 'Desserts & Cake',
      slug: 'desserts',
      description: 'Sweet stuff',
      sortOrder: 11,
      isActive: false,
      icon: null,
    });
    expect(updated.name).toBe('Desserts & Cake');
    expect(updated.isActive).toBe(false);
    // icon: null — очищает (parity с backend patch-семантикой).
    expect(updated.icon).toBeNull();
  });

  it('icon сохраняется в публичной выдаче; невалидный формат не отсекается здесь (валидация — форма, A6)', async () => {
    const created = await menuRepository.createCategory(SLUG, {
      name: 'Icon Parity',
      slug: 'icon-parity',
      description: null,
      sortOrder: 15,
      isActive: true,
      icon: 'fluent-emoji:sandwich',
    });
    const publicList = await menuRepository.getCategories(SLUG);
    const fromPublic = publicList.find((item) => item.id === created.id);
    expect(fromPublic?.icon).toBe('fluent-emoji:sandwich');

    const odd = await menuRepository.createCategory(SLUG, {
      name: 'Odd Icon',
      slug: 'odd-icon',
      description: null,
      sortOrder: 16,
      isActive: true,
      icon: 'not a valid icon!!',
    });
    expect(odd.icon).toBe('not a valid icon!!');

    await menuRepository.deleteCategory(SLUG, created.id);
    await menuRepository.deleteCategory(SLUG, odd.id);
  });

  it('дубль slug → ошибка (как backend 409)', async () => {
    await expect(
      menuRepository.createCategory(SLUG, { name: 'Dup', slug: 'shawarma', description: null, sortOrder: 5, isActive: true, icon: null }),
    ).rejects.toThrow(/уже существует/);
  });

  it('удаление категории с товарами → ошибка; пустую — удаляется', async () => {
    await expect(menuRepository.deleteCategory(SLUG, 'cat-1')).rejects.toThrow(/есть товары/);

    const empty = await menuRepository.createCategory(SLUG, {
      name: 'Empty Cat',
      slug: 'empty-cat',
      description: null,
      sortOrder: 20,
      isActive: true,
      icon: null,
    });
    const result = await menuRepository.deleteCategory(SLUG, empty.id);
    expect(result).toEqual({ id: empty.id, deleted: true });
  });
});

describe('admin products (mock)', () => {
  it('создание товара 250₽ → обновление цены → удаление', async () => {
    const created = await menuRepository.createProduct(SLUG, {
      categoryId: 'cat-1',
      name: 'Test Shaurma',
      slug: 'test-shaurma-crud',
      description: null,
      priceCents: 25_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: 'fluent-emoji:burrito',
      preparationTimeMin: 10,
      weightGrams: null,
      calories: null,
      isAvailable: true,
      sortOrder: 50,
      tags: ['hit'],
    });
    expect(created.basePrice).toBe(25_000);
    expect(created.isStopList).toBe(false);
    expect(created.icon).toBe('fluent-emoji:burrito');

    const updated = await menuRepository.updateProduct(SLUG, created.id, {
      categoryId: 'cat-1',
      name: 'Test Shaurma',
      slug: 'test-shaurma-crud',
      description: 'updated',
      priceCents: 30_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 10,
      weightGrams: null,
      calories: null,
      isAvailable: false,
      sortOrder: 50,
      tags: [],
    });
    expect(updated.basePrice).toBe(30_000);
    expect(updated.isStopList).toBe(true);
    // icon: null — очищает (parity с backend patch-семантикой).
    expect(updated.icon).toBeNull();

    const deleted = await menuRepository.deleteProduct(SLUG, created.id);
    expect(deleted).toEqual({ id: created.id, deleted: true });
    await expect(menuRepository.getProductBySlug(SLUG, 'test-shaurma-crud')).rejects.toThrow();
  });

  it('несуществующая категория → ошибка', async () => {
    await expect(
      menuRepository.createProduct(SLUG, {
        categoryId: 'cat-unknown',
        name: 'X',
        slug: 'x-product',
        description: null,
        priceCents: 10_000,
        oldPriceCents: null,
        imageUrl: null,
        icon: null,
        preparationTimeMin: 10,
        weightGrams: null,
        calories: null,
        isAvailable: true,
        sortOrder: 0,
        tags: [],
      }),
    ).rejects.toThrow(/категория/i);
  });

  it('старая цена не больше текущей → ошибка', async () => {
    await expect(
      menuRepository.createProduct(SLUG, {
        categoryId: 'cat-1',
        name: 'Bad Price',
        slug: 'bad-price-product',
        description: null,
        priceCents: 20_000,
        oldPriceCents: 10_000,
        imageUrl: null,
        icon: null,
        preparationTimeMin: 10,
        weightGrams: null,
        calories: null,
        isAvailable: true,
        sortOrder: 0,
        tags: [],
      }),
    ).rejects.toThrow(/старая цена/i);
  });
});

describe('admin modifiers (mock)', () => {
  it('группа создаётся у товара, опции добавляются/обновляются/удаляются', async () => {
    const product = await menuRepository.createProduct(SLUG, {
      categoryId: 'cat-1',
      name: 'Modifier Carrier',
      slug: 'modifier-carrier',
      description: null,
      priceCents: 20_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 10,
      weightGrams: null,
      calories: null,
      isAvailable: true,
      sortOrder: 60,
      tags: [],
    });

    const group = await menuRepository.createModifier(product.id, { name: 'Toppings', isRequired: false, maxSelect: 3 });
    expect(group.selectionType).toBe('multiple');
    expect(group.required).toBe(false);

    const withOption = await menuRepository.createOption(group.id, { name: 'Cheese', priceDeltaCents: 5_000, isDefault: false });
    expect(withOption.options).toHaveLength(1);

    const updatedOption = await menuRepository.updateOption(group.id, withOption.options[0]!.id, {
      name: 'Extra cheese',
      priceDeltaCents: 6_000,
      isDefault: true,
    });
    expect(updatedOption.options[0]?.name).toBe('Extra cheese');
    expect(updatedOption.options[0]?.priceDelta).toBe(6_000);
    expect(updatedOption.options[0]?.isDefault).toBe(true);

    const updatedGroup = await menuRepository.updateModifier(group.id, { name: 'Toppings', isRequired: true, maxSelect: 1 });
    expect(updatedGroup.required).toBe(true);
    expect(updatedGroup.selectionType).toBe('single');

    const removedOption = await menuRepository.deleteOption(group.id, updatedGroup.options[0]!.id);
    expect(removedOption.deleted).toBe(true);

    const removedGroup = await menuRepository.deleteModifier(group.id);
    expect(removedGroup.deleted).toBe(true);

    await menuRepository.deleteProduct(SLUG, product.id);
  });

  it('дефолтных опций не больше maxSelect', async () => {
    const product = await menuRepository.createProduct(SLUG, {
      categoryId: 'cat-1',
      name: 'Single Carrier',
      slug: 'single-carrier',
      description: null,
      priceCents: 10_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 10,
      weightGrams: null,
      calories: null,
      isAvailable: true,
      sortOrder: 70,
      tags: [],
    });
    const group = await menuRepository.createModifier(product.id, { name: 'Only One', isRequired: true, maxSelect: 1 });
    await menuRepository.createOption(group.id, { name: 'Default A', priceDeltaCents: 0, isDefault: true });
    await expect(
      menuRepository.createOption(group.id, { name: 'Default B', priceDeltaCents: 0, isDefault: true }),
    ).rejects.toThrow(/дефолтн/i);

    await menuRepository.deleteModifier(group.id);
    await menuRepository.deleteProduct(SLUG, product.id);
  });

  it('maxSelect ниже числа дефолтов → ошибка при обновлении (инвариант backend B2)', async () => {
    const product = await menuRepository.createProduct(SLUG, {
      categoryId: 'cat-1',
      name: 'Invariant Carrier',
      slug: 'invariant-carrier',
      description: null,
      priceCents: 15_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 10,
      weightGrams: null,
      calories: null,
      isAvailable: true,
      sortOrder: 80,
      tags: [],
    });
    const group = await menuRepository.createModifier(product.id, { name: 'Two Defaults', isRequired: false, maxSelect: 2 });
    await menuRepository.createOption(group.id, { name: 'Default A', priceDeltaCents: 0, isDefault: true });
    await menuRepository.createOption(group.id, { name: 'Default B', priceDeltaCents: 0, isDefault: true });

    await expect(
      menuRepository.updateModifier(group.id, { name: 'Two Defaults', isRequired: false, maxSelect: 1 }),
    ).rejects.toThrow(/Дефолтных опций 2 — не может быть больше maxSelect \(1\)/);

    await menuRepository.deleteModifier(group.id);
    await menuRepository.deleteProduct(SLUG, product.id);
  });

  it('adminGetProduct возвращает товар с группами модификаторов', async () => {
    const product = await menuRepository.createProduct(SLUG, {
      categoryId: 'cat-1',
      name: 'Detail Carrier',
      slug: 'detail-carrier',
      description: null,
      priceCents: 12_000,
      oldPriceCents: null,
      imageUrl: null,
      icon: null,
      preparationTimeMin: 8,
      weightGrams: 250,
      calories: 400,
      isAvailable: true,
      sortOrder: 90,
      tags: [],
    });
    const group = await menuRepository.createModifier(product.id, { name: 'Drinks', isRequired: true, maxSelect: 1 });
    await menuRepository.createOption(group.id, { name: 'Cola', priceDeltaCents: 3_000, isDefault: true });

    const detail = await menuRepository.adminGetProduct(SLUG, product.id);
    expect(detail.id).toBe(product.id);
    expect(detail.preparationTimeMin).toBe(8);
    expect(detail.weightGrams).toBe(250);
    expect(detail.calories).toBe(400);
    expect(detail.modifierGroups.map((item) => item.id)).toContain(group.id);

    await menuRepository.deleteModifier(group.id);
    await menuRepository.deleteProduct(SLUG, product.id);

    await expect(menuRepository.adminGetProduct(SLUG, product.id)).rejects.toThrow();
  });
});