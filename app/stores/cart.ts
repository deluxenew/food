/**
 * Корзина (клиентская поверхность).
 * Чистый Pinia-store без Nuxt-зависимостей — покрыт юнит-тестами.
 * Все суммы в копейках.
 */

import { defineStore } from 'pinia';
import { safeUUID } from '../utils/uuid';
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
  /** Mock-ставка процента (локальный расчёт скидки). */
  promoRate: number;
  /**
   * Скидка по результату серверной валидации промокода (копейки).
   * null — скидка считается локально по promoRate (mock); число, включая 0,
   * — приоритет у серверного расчёта (PERCENT/FIXED/FREE_DELIVERY).
   */
  promoDiscount: MoneyCents | null;
  deliveryFee: MoneyCents;
}

/** Пустое состояние корзины — единственное место, где оно определяется. */
export function emptyCartState(): CartState {
  return {
    items: [],
    channel: 'pickup',
    promoCode: null,
    promoRate: 0,
    promoDiscount: null,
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

    discount: (state): MoneyCents => {
      // Серверная скидка (validate промокода) имеет приоритет над локальной ставкой.
      if (state.promoDiscount !== null) return state.promoDiscount;
      const subtotal = state.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
      return Math.round((subtotal * state.promoRate) / 100);
    },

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
        // P3-7b: lineId — UUID, коллизии после гидратации из хранилища невозможны.
        lineId: safeUUID(),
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
        this.promoDiscount = null;
        return false;
      }
      this.promoCode = normalized;
      this.promoRate = rate;
      // Локальный расчёт по ставке — явная серверная скидка сбрасывается.
      this.promoDiscount = null;
      return true;
    },

    /**
     * Применяет результат валидации промокода (promotionsApi.validate):
     * backend уже посчитал итоговую скидку в копейках для любого типа акции.
     * promoRate обнуляется — getter discount использует promoDiscount.
     */
    applyPromoQuote(quote: { code: string; discountKopecks: number }): void {
      this.promoCode = quote.code.trim().toUpperCase();
      this.promoRate = 0;
      this.promoDiscount = Math.max(0, Math.trunc(Number(quote.discountKopecks) || 0));
    },

    clearPromo(): void {
      this.promoCode = null;
      this.promoRate = 0;
      this.promoDiscount = null;
    },

    /** Очистка после оформления заказа. */
    clear(): void {
      this.$patch(emptyCartState());
    },
  },
});