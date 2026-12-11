/** Корзина: обёртка над store + удобное добавление товара. */

import { useCartStore } from '../stores/cart';
import type { CartModifier, OrderChannel } from '../types/domains/orders';
import type { Product } from '../types/domains/menu';

export function useCart() {
  const store = useCartStore();

  function addProduct(product: Product, modifiers: CartModifier[] = [], quantity = 1): void {
    store.addItem(
      {
        productId: product.id,
        name: product.name,
        slug: product.slug,
        imageUrl: product.imageUrl,
        basePrice: product.basePrice,
        modifiers,
      },
      quantity,
    );
  }

  function setChannel(channel: OrderChannel): void {
    store.setChannel(channel);
  }

  return {
    store,
    items: computed(() => store.items),
    itemCount: computed(() => store.itemCount),
    subtotal: computed(() => store.subtotal),
    discount: computed(() => store.discount),
    total: computed(() => store.total),
    isEmpty: computed(() => store.isEmpty),
    channel: computed(() => store.channel),
    promoCode: computed(() => store.promoCode),
    addProduct,
    addItem: store.addItem,
    setQuantity: store.setQuantity,
    increment: store.increment,
    decrement: store.decrement,
    removeItem: store.removeItem,
    setChannel,
    setDeliveryFee: store.setDeliveryFee,
    applyPromoCode: store.applyPromoCode,
    clearPromo: store.clearPromo,
    clear: store.clear,
  };
}