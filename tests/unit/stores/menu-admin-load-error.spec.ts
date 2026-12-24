import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useMenuStore } from '../../../app/stores/domain/menu';
import type { Product } from '../../../app/types/domains/menu';

/**
 * Admin-лоадеры меню не глотают ошибку загрузки молча: при RBAC-403 (роль
 * STAFF на /admin/menu/*, backend @Roles(TENANT_OWNER, MANAGER)) ошибка
 * уходит в adminError — поле, которое рендерят admin-страницы (testid
 * admin-error) — а не в store.error (поле витрины). Иначе таблица показывает
 * пустое «Нет данных» без объяснения.
 *
 * vi.mock/vi.hoisted поднимаются vitest-трансформом над импортами, поэтому
 * моки применяются до инициализации стора (паттерн courier-actions.spec.ts).
 */
const { menuApiMock } = vi.hoisted(() => ({
  menuApiMock: {
    adminListCategories: vi.fn(),
    adminListProducts: vi.fn(),
    adminGetProduct: vi.fn(),
  },
}));

vi.mock('../../../app/services/api/endpoints/menu', () => ({ menuApi: menuApiMock }));

function fakeProduct(): Product {
  return {
    id: 'p1',
    tenantSlug: 'demo-shaurma',
    categoryId: 'c1',
    name: 'Шаурма',
    slug: 'shaurma',
    description: null,
    basePrice: 25000,
    oldPrice: null,
    preparationTimeMin: 10,
    weightGrams: 300,
    calories: 500,
    imageUrl: null,
    icon: null,
    isActive: true,
    isStopList: false,
    modifierGroups: [],
  };
}

beforeEach(() => {
  setActivePinia(createPinia());
  menuApiMock.adminListCategories.mockReset();
  menuApiMock.adminListProducts.mockReset();
  menuApiMock.adminGetProduct.mockReset();
});

describe('menu store: ошибки admin-загрузки видны в adminError', () => {
  it('403 на категориях/товарах → adminError заполнен, error (витрина) пуст', async () => {
    const store = useMenuStore();
    menuApiMock.adminListCategories.mockRejectedValue(new Error('Роль STAFF не имеет доступа'));
    menuApiMock.adminListProducts.mockRejectedValue(new Error('Роль STAFF не имеет доступа'));

    await store.loadAdminCategories('demo-shaurma');
    await store.loadAdminProducts('demo-shaurma');

    expect(store.adminError).toBe('Роль STAFF не имеет доступа');
    expect(store.error).toBeNull();
    expect(store.categories).toEqual([]);
    expect(store.products).toEqual([]);
    expect(store.loading).toBe(false);
  });

  it('сбой загрузки деталей товаров → adminError заполнен', async () => {
    const store = useMenuStore();
    store.products = [fakeProduct()];
    menuApiMock.adminGetProduct.mockRejectedValue(new Error('Роль STAFF не имеет доступа'));

    await store.adminLoadProductModifiers('demo-shaurma');

    expect(store.adminError).toBe('Роль STAFF не имеет доступа');
    expect(store.modifierGroups).toEqual([]);
  });
});