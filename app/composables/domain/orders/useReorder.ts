/**
 * R1.4a: повтор заказа в корзину с актуальным меню и tenant-изоляцией.
 * Корзина не трогается, если заказ относится к другому тенанту.
 */
import { menuApi } from '../../../services/api/endpoints/menu';
import { reorderItems } from '../../../utils/reorder';
import { useCartStore } from '../../../stores/cart';
import { useUiStore } from '../../../stores/ui';
import type { CartModifier, Order } from '../../../types/domains/orders';

export interface ReorderOutcome {
  added: number;
  skipped: number;
  priceChanged: boolean;
}

export function useReorder() {
  const cart = useCartStore();
  const ui = useUiStore();

  /** @param currentTenantSlug — slug активного тенанта (не из заказа). */
  async function repeat(order: Order, currentTenantSlug: string): Promise<ReorderOutcome | null> {
    if (order.tenantSlug !== currentTenantSlug) {
      ui.addToast('Заказ относится к другой точке — меню не добавлено', 'danger');
      return null;
    }
    const [products, modifierGroups] = await Promise.all([
      menuApi.getProducts(currentTenantSlug),
      menuApi.getModifierGroups(currentTenantSlug),
    ]);
    const result = reorderItems({ order, products, modifierGroups });
    if (result.items.length === 0) {
      ui.addToast('Все позиции заказа недоступны в текущем меню', 'warning');
      return { added: 0, skipped: result.skipped, priceChanged: false };
    }
    // addItem сам объединяет одинаковые позиции и генерирует lineId.
    for (const item of result.items) {
      cart.addItem(
        {
          productId: item.productId,
          name: item.name,
          slug: item.slug,
          imageUrl: item.imageUrl,
          basePrice: item.unitPrice - item.modifiers.reduce((acc: number, m: CartModifier) => acc + m.priceDelta, 0),
          modifiers: item.modifiers,
          note: item.note,
        },
        item.quantity,
      );
    }
    if (result.skipped > 0) {
      ui.addToast(`${result.skipped} позиций недоступны и не добавлены`, 'warning');
    }
    if (result.priceChanged > 0) ui.addToast('Цены изменились — итог пересчитан', 'info');
    ui.addToast('Заказ добавлен в корзину', 'success');
    return { added: result.items.length, skipped: result.skipped, priceChanged: result.priceChanged > 0 };
  }

  return { repeat };
}
