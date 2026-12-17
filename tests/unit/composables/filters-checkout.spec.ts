import { describe, expect, it } from 'vitest';
import { applyProductFilters } from '../../../app/composables/domain/menu/useProductFilters';
import { validateCheckout } from '../../../app/composables/domain/orders/useCheckout';
import type { Product } from '../../../app/types/domains/menu';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p1',
    tenantSlug: 'demo-shaurma',
    categoryId: 'cat-shawarma',
    slug: 'shawarma-classic',
    name: 'Шаурма классическая',
    description: null,
    imageUrl: null,
    icon: null,
    basePrice: 25000,
    oldPrice: null,
    preparationTimeMin: 10,
    weightGrams: 300,
    calories: 500,
    isActive: true,
    isStopList: false,
    sortOrder: 1,
    modifierGroupIds: [],
    tags: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('applyProductFilters', () => {
  const products: Product[] = [
    makeProduct(),
    makeProduct({ id: 'p2', name: 'Кола', slug: 'cola', categoryId: 'cat-drinks', basePrice: 5000 }),
    makeProduct({ id: 'p3', name: 'Шаурма XL', slug: 'shawarma-xl', isStopList: true }),
    makeProduct({ id: 'p4', name: 'Скрытый товар', slug: 'hidden', isActive: false }),
  ];

  it('фильтрует по категории', () => {
    const result = applyProductFilters(products, { categoryId: 'cat-drinks' });
    expect(result.map((product) => product.id)).toEqual(['p2']);
  });

  it('ищет по имени (без учёта регистра)', () => {
    const result = applyProductFilters(products, { search: 'кола' });
    expect(result.map((product) => product.id)).toEqual(['p2']);
    const shawarma = applyProductFilters(products, { search: 'ШАУРМА' });
    expect(shawarma.map((product) => product.id)).toEqual(['p1', 'p3']);
  });

  it('onlyAvailable скрывает stop-list и неактивные', () => {
    const result = applyProductFilters(products, { onlyAvailable: true });
    expect(result.map((product) => product.id)).toEqual(['p1', 'p2']);
  });

  it('maxPrice ограничивает сверху', () => {
    const result = applyProductFilters(products, { maxPrice: 10000 });
    expect(result.map((product) => product.id)).toEqual(['p2']);
  });

  it('пустые фильтры возвращают всё', () => {
    expect(applyProductFilters(products, {})).toHaveLength(products.length);
  });
});

describe('validateCheckout', () => {
  const baseValues = {
    customerName: 'Иван',
    customerPhone: '+7 999 123-45-67',
    deliveryAddress: '',
    promoCode: '',
    paymentMethodId: '',
    note: '',
  };

  it('валидный pickup-заказ проходит', () => {
    const result = validateCheckout('pickup', baseValues);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
  });

  it('имя обязательно', () => {
    const result = validateCheckout('pickup', { ...baseValues, customerName: ' ' });
    expect(result.valid).toBe(false);
    expect(result.errors.customerName).toBeDefined();
  });

  it('телефон проверяется по длине цифр', () => {
    expect(validateCheckout('pickup', { ...baseValues, customerPhone: '123' }).valid).toBe(false);
    expect(validateCheckout('pickup', { ...baseValues, customerPhone: '+7 (999) 123-45-67' }).valid).toBe(true);
  });

  it('delivery требует адрес, pickup — нет', () => {
    expect(validateCheckout('delivery', baseValues).errors.deliveryAddress).toBeDefined();
    expect(validateCheckout('pickup', baseValues).valid).toBe(true);
    expect(validateCheckout('delivery', { ...baseValues, deliveryAddress: 'ул. Ленина, 1' }).valid).toBe(true);
  });
});