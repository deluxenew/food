import { describe, expect, it } from 'vitest';
import { reorderItems } from '../../../app/utils/reorder';
import type { Order, CartModifier } from '../../../app/types/domains/orders';
import type { ModifierGroup, Product } from '../../../app/types/domains/menu';

/** R1.4a: повтор заказа — сопоставление снапшота и актуального меню. */
const modifier: CartModifier = { optionId: 'opt-1', modifierId: 'grp-1', name: '25 см', priceDelta: 0 };
const product: Product = {
  id: 'p-1',
  tenantSlug: 'demo-shaurma',
  categoryId: 'c-1',
  slug: 'shaurma',
  name: 'Шаурма с курицей',
  description: null,
  imageUrl: null,
  icon: null,
  basePrice: 30000,
  oldPrice: null,
  preparationTimeMin: 10,
  weightGrams: 350,
  calories: 600,
  isActive: true,
  isStopList: false,
  sortOrder: 1,
  modifierGroupIds: ['grp-1'],
  tags: [],
  updatedAt: '2026-01-01T00:00:00.000Z',
};
const group: ModifierGroup = {
  id: 'grp-1',
  tenantSlug: 'demo-shaurma',
  name: 'Размер',
  selectionType: 'single',
  minSelections: 1,
  maxSelections: 1,
  required: true,
  options: [{ id: 'opt-1', name: '25 см', priceDelta: 0, isDefault: true }],
};

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: 'ord-1',
    tenantSlug: 'demo-shaurma',
    number: 1,
    channel: 'pickup',
    status: 'completed',
    paymentStatus: 'paid',
    items: [{ productId: 'p-1', name: product.name, quantity: 2, unitPrice: 30000, modifiers: [modifier], note: null }],
    subtotal: 60000,
    deliveryFee: 0,
    discount: 0,
    total: 60000,
    currency: 'RUB',
    customerName: null,
    customerPhone: null,
    deliveryAddress: null,
    promoCode: null,
    note: null,
    courierId: null,
    estimatedReadyAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('reorderItems (R1.4a)', () => {
  it('живой товар: цена и количество из снапшота, модификатор сохранён', () => {
    const res = reorderItems({ order: order(), products: [product], modifierGroups: [group] });
    expect(res.items).toHaveLength(1);
    expect(res.items[0]).toMatchObject({ productId: 'p-1', quantity: 2, unitPrice: 30000, modifiers: [modifier] });
    expect(res.skipped).toBe(0);
    expect(res.priceChanged).toBe(0);
  });

  it('цена изменилась — берём актуальную из меню', () => {
    const res = reorderItems({
      order: order({ items: [{ ...order().items[0]!, unitPrice: 25000 }] }),
      products: [{ ...product, basePrice: 35000 }],
      modifierGroups: [group],
    });
    expect(res.items[0]!.unitPrice).toBe(35000);
    expect(res.priceChanged).toBe(1);
  });

  it('несуществующий товар или стоп-лист пропускается', () => {
    const missing = reorderItems({
      order: order({ items: [{ ...order().items[0]!, productId: 'gone', name: 'gone' }] }),
      products: [product],
      modifierGroups: [group],
    });
    expect(missing.items).toHaveLength(0);
    expect(missing.skipped).toBe(1);

    const stopped = reorderItems({
      order: order(),
      products: [{ ...product, isStopList: true }],
      modifierGroups: [group],
    });
    expect(stopped.items).toHaveLength(0);
    expect(stopped.unavailable).toBe(1);
  });

  it('fallback по имени, если productId в снапшоте устарел', () => {
    const res = reorderItems({
      order: order({ items: [{ ...order().items[0]!, productId: 'old-id' }] }),
      products: [product],
      modifierGroups: [group],
    });
    expect(res.items[0]!.productId).toBe('p-1');
  });

  it('устаревший модификатор отбрасывается, позиция остаётся', () => {
    const res = reorderItems({
      order: order({ items: [{ ...order().items[0]!, modifiers: [{ ...modifier, optionId: 'gone-opt' }] }] }),
      products: [product],
      modifierGroups: [group],
    });
    expect(res.items).toHaveLength(1);
    expect(res.items[0]!.modifiers).toHaveLength(0);
    expect(res.droppedModifiers).toBe(1);
  });
});
