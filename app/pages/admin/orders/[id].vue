<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { useOrderStatus, ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import { formatDateTime } from '../../../utils/dates';
import { useUiStore } from '../../../stores/ui';
import OrderStatusTimeline from '../../../components/domain/orders/OrderStatusTimeline.vue';
import type { Order } from '../../../types/domains/orders';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const route = useRoute();
const tenantStore = useTenantStore();
const orders = useOrders(() => tenantStore.slug ?? '');
const loading = orders.loading;
const statusActions = useOrderStatus(() => tenantStore.slug ?? '');
const uiStore = useUiStore();

const order = ref<Order | null>(null);
const busy = ref(false);

async function refresh(): Promise<void> {
  if (!tenantStore.slug) return;
  order.value = await orders.loadById(String(route.params['id'] ?? ''));
}

onMounted(async () => {
  await refresh();
  if (!order.value) {
    throw createError({ statusCode: 404, statusMessage: 'Заказ не найден' });
  }
});

async function onAdvance(): Promise<void> {
  if (!order.value) return;
  busy.value = true;
  try {
    await statusActions.advance(order.value.id);
    uiStore.addToast('Статус обновлён', 'success');
    await refresh();
  } finally {
    busy.value = false;
  }
}

async function onCancel(): Promise<void> {
  if (!order.value) return;
  busy.value = true;
  try {
    await statusActions.cancel(order.value.id);
    uiStore.addToast('Заказ отменён', 'warning');
    await refresh();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/admin/orders" class="text-sm text-brand">← Все заказы</NuxtLink>

    <!-- Скелетон во время загрузки; после неудачи страница уже бросает 404. -->
    <AppSkeleton v-if="loading" :lines="4" class="mt-4" />

    <article v-else-if="order" class="card mt-3 flex flex-col gap-4 p-4" data-testid="admin-order-detail">
      <header class="flex items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-semibold text-ink-1">Заказ №{{ order.number }}</h1>
          <p class="text-xs text-ink-3">
            {{ formatDateTime(order.createdAt) }} ·
            {{ order.channel === 'delivery' ? 'доставка' : 'самовывоз' }}
          </p>
          <p v-if="order.customerName" class="text-xs text-ink-2">
            {{ order.customerName }}{{ order.customerPhone ? ` · ${order.customerPhone}` : '' }}
          </p>
          <p v-if="order.deliveryAddress" class="text-xs text-ink-2">{{ order.deliveryAddress }}</p>
        </div>
        <AppBadge :label="ORDER_STATUS_META[order.status].label" :tone="ORDER_STATUS_META[order.status].tone" />
      </header>

      <OrderStatusTimeline :status="order.status" />

      <ul class="divide-y divide-line text-sm">
        <li v-for="(item, index) in order.items" :key="`${item.productId}-${index}`" class="flex items-center justify-between gap-2 py-2">
          <div>
            <span class="text-ink-1">{{ item.name }} ×{{ item.quantity }}</span>
            <p v-if="item.modifiers.length" class="text-xs text-ink-3">
              {{ item.modifiers.map((m) => m.name).join(', ') }}
            </p>
          </div>
          <AppMoney :amount="item.unitPrice * item.quantity" />
        </li>
      </ul>

      <div class="flex items-center justify-between border-t border-line pt-3">
        <p class="text-base font-semibold" data-testid="order-total"><AppMoney :amount="order.total" /></p>
        <div class="flex gap-2">
          <AppButton
            v-if="order.status !== 'completed' && order.status !== 'cancelled'"
            :loading="busy"
            data-testid="order-advance"
            @click="onAdvance"
          >
            Следующий статус
          </AppButton>
          <AppButton
            v-if="order.status !== 'cancelled' && order.status !== 'completed'"
            variant="secondary"
            :loading="busy"
            data-testid="order-cancel"
            @click="onCancel"
          >
            Отменить
          </AppButton>
        </div>
      </div>
    </article>
  </div>
</template>