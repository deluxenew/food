/**
 * R1.4a: повтор заказа — сопоставление снапшотов позиций с актуальным меню.
 * Чистая функция (unit-тестируема): unavailable позиции пропускаются,
 * цены берутся из текущего меню, модификаторы переносятся только если
 * их опции ещё присутствуют в живых группах товара.
 */
import type { CartItem, CartModifier, Order } from '../types/domains/orders';
import type { ModifierGroup, Product } from '../types/domains/menu';

export interface ReorderInputs {
  order: Order;
  products: readonly Product[];
  modifierGroups: readonly ModifierGroup[];
}

export interface ReorderResult {
  items: CartItem[];
  /** Количество пропущенных позиций (нет в меню / stop-list). */
  skipped: number;
  /** Количество позиций с изменившейся ценой. */
  priceChanged: number;
  /** Количество модификаторов, отброшенных как устаревшие. */
  droppedModifiers: number;
  /** Товар найден, но неактивен/в стоп-листе — отдельный случай для сообщения. */
  unavailable: number;
}

/** Живые опции модификаторов товара в текущем меню. */
function liveOptionsFor(product: Product, groups: readonly ModifierGroup[]): Map<string, CartModifier> {
  const groupIds = new Set(product.modifierGroupIds);
  const result = new Map<string, CartModifier>();
  for (const group of groups) {
    if (!groupIds.has(group.id)) continue;
    for (const option of group.options) {
      result.set(option.id, {
        optionId: option.id,
        modifierId: group.id,
        name: option.name,
        priceDelta: option.priceDelta,
      });
    }
  }
  return result;
}

export function reorderItems({ order, products, modifierGroups }: ReorderInputs): ReorderResult {
  const result: ReorderResult = { items: [], skipped: 0, priceChanged: 0, droppedModifiers: 0, unavailable: 0 };
  const byName = new Map(products.map((product) => [product.name, product]));

  for (const item of order.items) {
    // Snapshot несёт productId; запасной ключ — имя товара (slug в снапшоте не хранится).
    const product =
      products.find((entry) => entry.id === item.productId) ??
      byName.get(item.name);
    if (!product) {
      result.skipped += 1;
      continue;
    }
    if (!product.isActive || product.isStopList) {
      result.unavailable += 1;
      result.skipped += 1;
      continue;
    }

    const live = liveOptionsFor(product, modifierGroups);
    const modifiers: CartModifier[] = [];
    for (const snapshot of item.modifiers) {
      const current = live.get(snapshot.optionId);
      if (current) modifiers.push(current);
      else result.droppedModifiers += 1;
    }
    const unitPrice = product.basePrice + modifiers.reduce((acc, modifier) => acc + modifier.priceDelta, 0);
    if (unitPrice !== item.unitPrice) result.priceChanged += 1;

    result.items.push({
      lineId: '',
      productId: product.id,
      name: product.name,
      slug: product.slug,
      quantity: item.quantity,
      unitPrice,
      imageUrl: product.imageUrl,
      modifiers,
      note: item.note,
    });
  }

  return result;
}
