/**
 * Персистентность корзины между переходами (localStorage).
 * Store остаётся чистым Pinia (юнит-тесты), а здесь — только клиентская обвязка:
 * гидратация до монтирования + подписка на изменения.
 * Корзина привязана к тенанту: при смене тенанта сбрасывается.
 */

import { reconcileLineIds, useCartStore } from '../stores/cart';
import { TENANT_COOKIE } from '../services/api/cookies';
import type { CartItem, OrderChannel } from '../types/domains/orders';
import type { MoneyCents } from '../types/common';

const CART_KEY = 'cart:v1';

interface PersistedCartState {
  items: CartItem[];
  channel: OrderChannel;
  promoCode: string | null;
  promoRate: number;
  deliveryFee: MoneyCents;
}

interface PersistedCart {
  tenantSlug: string | null;
  state: PersistedCartState;
}

function isPersistedCart(value: unknown): value is PersistedCart {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as PersistedCart;
  const state = candidate.state;
  return (
    typeof state === 'object' &&
    state !== null &&
    Array.isArray(state.items) &&
    (state.channel === 'pickup' || state.channel === 'delivery') &&
    typeof state.promoRate === 'number' &&
    typeof state.deliveryFee === 'number'
  );
}

export default defineNuxtPlugin(() => {
  const cart = useCartStore();
  const tenantCookie = useCookie<string | null>(TENANT_COOKIE, { default: () => null });

  try {
    const raw = localStorage.getItem(CART_KEY);
    if (raw !== null) {
      const parsed: unknown = JSON.parse(raw);
      if (isPersistedCart(parsed) && parsed.tenantSlug === (tenantCookie.value ?? null)) {
        cart.$patch(parsed.state);
        reconcileLineIds(parsed.state.items);
      } else {
        localStorage.removeItem(CART_KEY);
      }
    }
  } catch {
    localStorage.removeItem(CART_KEY);
  }

  cart.$subscribe((_mutation, state) => {
    try {
      const payload: PersistedCart = { tenantSlug: tenantCookie.value ?? null, state };
      localStorage.setItem(CART_KEY, JSON.stringify(payload));
    } catch {
      // localStorage может быть недоступен (quota/private mode) — не ломаем UX.
    }
  });
});