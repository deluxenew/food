/**
 * Персистентность корзины между переходами (localStorage, per-tenant ключи).
 * Store остаётся чистым Pinia (юнит-тесты), здесь — только клиентская обвязка:
 * гидратация до монтирования + подписка на изменения + переключение тенанта.
 *
 * При смене тенанта текущее состояние сохраняется под СТАРЫМ ключом,
 * а корзина загружается из ключа НОВОГО тенанта (или очищается).
 * Иначе позиции одного тенанта утекают в заказ другого.
 */

import { emptyCartState, reconcileLineIds, useCartStore } from '../stores/cart';
import { useTenantStore } from '../stores/tenant';
import {
  migrateLegacyCart,
  readCart,
  switchTenantCart,
  writeCart,
  type PersistedCartState,
} from '../services/cart-persistence';

export default defineNuxtPlugin(() => {
  const cart = useCartStore();
  const tenantStore = useTenantStore();

  // Подавляет запись в $subscribe во время программного переключения тенанта.
  let isSwitching = false;

  try {
    migrateLegacyCart(localStorage);
  } catch {
    // localStorage недоступен — работаем без персистентности.
  }

  /** Загружает корзину тенанта в store (без записи обратно в хранилище). */
  function hydrate(slug: string | null): void {
    isSwitching = true;
    try {
      let state: PersistedCartState | null = null;
      try {
        state = readCart(localStorage, slug);
      } catch {
        state = null;
      }
      cart.$patch(state ?? emptyCartState());
      if (state) reconcileLineIds(state.items);
    } finally {
      isSwitching = false;
    }
  }

  // Стартовая гидратация по текущему тенанту (к моменту запуска плагина
  // tenant-резолв уже выполнен middleware'ом и состояние перенесено из SSR).
  hydrate(tenantStore.slug);

  // Смена тенанта внутри сессии: сохраняем под старым ключом, грузим новый.
  watch(
    () => tenantStore.slug,
    (toSlug, fromSlug) => {
      if (toSlug === fromSlug) return;
      isSwitching = true;
      try {
        let next: PersistedCartState | null = null;
        try {
          next = switchTenantCart(localStorage, fromSlug, toSlug, cart.$state);
        } catch {
          next = null;
        }
        cart.$patch(next ?? emptyCartState());
        if (next) reconcileLineIds(next.items);
      } finally {
        isSwitching = false;
      }
    },
    { flush: 'sync' },
  );

  cart.$subscribe((_mutation, state) => {
    if (isSwitching) return;
    try {
      writeCart(localStorage, tenantStore.slug, state);
    } catch {
      // localStorage может быть недоступен (quota/private mode) — не ломаем UX.
    }
  });
});
