<template>
  <NuxtLink
    :to="linkTo"
    class="card flex items-center justify-between gap-3 p-4 hover:border-brand"
    data-testid="order-card"
  >
    <div class="min-w-0">
      <div class="flex items-center gap-2">
        <span class="text-sm font-semibold text-ink-1">Заказ №{{ order.number }}</span>
        <AppBadge :label="meta[order.status].label" :tone="meta[order.status].tone" />
      </div>
      <p class="mt-1 truncate text-xs text-ink-3">
        {{ order.items.map((item) => `${item.name} ×${item.quantity}`).join(', ') }}
      </p>
      <p class="mt-1 text-xs text-ink-3">{{ formatDateTime(order.createdAt) }}</p>
    </div>
    <AppMoney :amount="order.total" class="shrink-0 text-sm font-semibold" />
  </NuxtLink>
</template>

<script setup lang="ts">
import { ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import { formatDateTime } from '../../../utils/dates';
import type { Order } from '../../../types/domains/orders';

const props = withDefaults(
  defineProps<{
    order: Order;
    /** Префикс ссылки (заканчивается на "/"): id заказа дописывается автоматически. */
    linkTo?: string;
  }>(),
  {},
);

const meta = ORDER_STATUS_META;
const linkTo = computed(() => `${props.linkTo ?? '/client/orders/'}${props.order.id}`);
</script>