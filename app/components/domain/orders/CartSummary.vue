<template>
  <div class="card p-4" data-testid="cart-summary">
    <h3 class="mb-3 text-sm font-semibold text-ink-1">Корзина</h3>

    <AppEmptyState v-if="items.length === 0" title="Корзина пуста" description="Добавьте товары из меню." />

    <template v-else>
      <ul class="divide-y divide-line">
        <li v-for="item in items" :key="item.lineId" class="flex flex-col gap-1.5 py-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-2">
          <div class="min-w-0">
            <p class="truncate font-medium text-ink-1">{{ item.name }}</p>
            <p v-if="item.modifiers.length" class="truncate text-xs text-ink-3">
              {{ item.modifiers.map((m) => m.name).join(', ') }}
            </p>
          </div>
          <div class="flex items-center justify-between gap-1 sm:justify-end">
            <div class="flex items-center gap-1">
              <button type="button" class="btn btn-secondary btn-sm" @click="cart.decrement(item.lineId)">−</button>
              <span class="w-6 text-center" data-testid="line-qty">{{ item.quantity }}</span>
              <button type="button" class="btn btn-secondary btn-sm" @click="cart.increment(item.lineId)">+</button>
            </div>
            <div class="flex items-center gap-1">
              <AppMoney :amount="item.unitPrice * item.quantity" class="w-20 text-right text-xs" />
              <button type="button" class="btn btn-ghost btn-sm" @click="cart.removeItem(item.lineId)">✕</button>
            </div>
          </div>
        </li>
      </ul>

      <dl class="mt-3 space-y-1 border-t border-line pt-3 text-sm">
        <div class="flex justify-between">
          <dt class="text-ink-3">Сумма</dt>
          <dd><AppMoney :amount="cart.subtotal.value" /></dd>
        </div>
        <div v-if="cart.discount.value > 0" class="flex justify-between text-success">
          <dt>Скидка{{ cart.promoCode.value ? ` (${cart.promoCode.value})` : '' }}</dt>
          <dd>−<AppMoney :amount="cart.discount.value" /></dd>
        </div>
        <div class="flex justify-between">
          <dt class="text-ink-3">Доставка</dt>
          <dd>
            <span v-if="cart.channel.value === 'delivery'"><AppMoney :amount="cart.store.deliveryFee" /></span>
            <span v-else>самовывоз</span>
          </dd>
        </div>
        <div class="flex justify-between text-base font-semibold">
          <dt>Итого</dt>
          <dd data-testid="cart-total"><AppMoney :amount="cart.total.value" /></dd>
        </div>
      </dl>

      <slot name="action" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useCart } from '../../../composables/useCart';
import type { CartItem } from '../../../types/domains/orders';

defineProps<{
  items: CartItem[];
}>();

const cart = useCart();
</script>