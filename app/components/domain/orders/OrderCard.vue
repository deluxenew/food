<template>
  <div class="card flex items-center justify-between gap-3 p-4" data-testid="order-card">
    <NuxtLink :to="linkTo" class="flex min-w-0 flex-1 items-center justify-between gap-3">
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
    <div class="flex shrink-0 flex-col gap-1">
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        :data-testid="`reorder-${order.id}`"
        :disabled="busy"
        @click="onReorder"
      >
        {{ busy ? '…' : 'Повторить' }}
      </button>
      <!-- R1.5b: отмена клиентом (только в окне отмены) -->
      <OrderCancelControl :order="order" :tenant-slug="tenant.slug ?? ''" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import { useReorder } from '../../../composables/domain/orders/useReorder';
import OrderCancelControl from './OrderCancelControl.vue';
import { useTenantStore } from '../../../stores/tenant';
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
const tenant = useTenantStore();
const { repeat } = useReorder();
const busy = ref(false);

async function onReorder(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await repeat(props.order, tenant.slug ?? '');
  } finally {
    busy.value = false;
  }
}
</script>