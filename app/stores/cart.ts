/**
 * Корзина (клиентская поверхность).
 * Чистый Pinia-store без Nuxt-зависимостей — покрыт юнит-тестами.
 * Все суммы в копейках.
 */

import { defineStore } from 'pinia';
import type {
  CartItem,
  CartModifier,
  OrderChannel,
} from '../types/domains/orders';
import type { MoneyCents } from '../types/common';

export interface AddToCartInput {
  productId: string;
  name: string;
  slug?: string;
  imageUrl?: string | null;
  basePrice: MoneyCents;
  modifiers?: CartModifier[];
  quantity?: number;
  note?: string | null;
}

/** Промокоды mock-уровня: код → процент скидки. */
export const PROMO_RATES: Record<string, number> = {
  SHAWARMA10: 10,
};

let lineCounter = 0;

function nextLineId(): string {
  lineCounter += 1;
  return `line-${lineCounter}`;
}

/**
 * Синхронизирует счётчик lineId после гидратации корзины из хранилища,
 * чтобы новые позиции не получали id, уже занятый восстановленными.
 */
export function reconcileLineIds(items: CartItem[]): void {
  const max = items.reduce((acc, item) => {
    const parsed = Number.parseInt(item.lineId.replace(/^line-/, ''), 10);
    return Number.isFinite(parsed) && parsed > acc ? parsed : acc;
  }, 0);
  lineCounter = Math.max(lineCounter, max);
}

function unitPriceOf(basePrice: MoneyCents, modifiers: CartModifier[]): MoneyCents {
  return basePrice + modifiers.reduce((acc, modifier) => acc + modifier.priceDelta, 0);
}

function signatureOf(input: { productId: string; modifiers?: CartModifier[]; note?: string | null }): string {
  const modifierIds = (input.modifiers ?? [])
    .map((modifier) => modifier.optionId)
    .sort()
    .join(',');
  return `${input.productId}|${modifierIds}|${input.note ?? ''}`;
}

interface CartState {
  items: CartItem[];
  channel: OrderChannel;
  promoCode: string | null;
  promoRate: number;
  deliveryFee: MoneyCents;
}

/** Пустое состояние корзины — единственное место, где оно определяется. */
export function emptyCartState(): CartState {
  return {
    items: [],
    channel: 'pickup',
    promoCode: null,
    promoRate: 0,
    deliveryFee: 0,
  };
}

export const useCartStore = defineStore('cart', {
  state: (): CartState => emptyCartState(),

  getters: {
    itemCount: (state): number =>
      state.items.reduce((acc, item) => acc + item.quantity, 0),

    subtotal: (state): MoneyCents =>
      state.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),

    discount: (state): MoneyCents =>
      Math.round((state.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0) * state.promoRate) / 100),

    total(state): MoneyCents {
      const base = Math.max(0, this.subtotal - this.discount);
      return base + (state.channel === 'delivery' ? state.deliveryFee : 0);
    },

    isEmpty: (state): boolean => state.items.length === 0,
  },

  actions: {
    /** Добавляет товар; одинаковые позиции (товар + модификаторы + заметка) объединяются. */
    addItem(input: AddToCartInput, quantity = 1): void {
      const modifiers = input.modifiers ?? [];
      const signature = signatureOf(input);
      const existing = this.items.find((item) => signatureOf(item) === signature);
      if (existing) {
        existing.quantity += quantity;
        return;
      }
      this.items.push({
        lineId: nextLineId(),
        productId: input.productId,
        name: input.name,
        slug: input.slug ?? input.productId,
        quantity,
        unitPrice: unitPriceOf(input.basePrice, modifiers),
        imageUrl: input.imageUrl ?? null,
        modifiers,
        note: input.note ?? null,
      });
    },

    setQuantity(lineId: string, quantity: number): void {
      const item = this.items.find((entry) => entry.lineId === lineId);
      if (!item) return;
      if (quantity <= 0) {
        this.removeItem(lineId);
        return;
      }
      item.quantity = quantity;
    },

    increment(lineId: string): void {
      const item = this.items.find((entry) => entry.lineId === lineId);
      if (item) item.quantity += 1;
    },

    decrement(lineId: string): void {
      const item = this.items.find((entry) => entry.lineId === lineId);
      if (item) this.setQuantity(lineId, item.quantity - 1);
    },

    removeItem(lineId: string): void {
      this.items = this.items.filter((item) => item.lineId !== lineId);
    },

    setChannel(channel: OrderChannel): void {
      this.channel = channel;
    },

    setDeliveryFee(fee: MoneyCents): void {
      this.deliveryFee = Math.max(0, fee);
    },

    /** Возвращает false, если промокод неизвестен. */
    applyPromoCode(code: string): boolean {
      const normalized = code.trim().toUpperCase();
      const rate = PROMO_RATES[normalized];
      if (rate === undefined) {
        this.promoCode = null;
        this.promoRate = 0;
        return false;
      }
      this.promoCode = normalized;
      this.promoRate = rate;
      return true;
    },

    clearPromo(): void {
      this.promoCode = null;
      this.promoRate = 0;
    },

    /** Очистка после оформления заказа. */
    clear(): void {
      this.$patch(emptyCartState());
    },
  },
});