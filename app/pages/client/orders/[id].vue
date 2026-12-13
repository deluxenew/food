<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import { formatDateTime } from '../../../utils/dates';
import OrderStatusTimeline from '../../../components/domain/orders/OrderStatusTimeline.vue';
import type { Order } from '../../../types/domains/orders';

definePageMeta({ layout: 'client' });

const route = useRoute();
const router = useRouter();
const tenantStore = useTenantStore();
const orders = useOrders(tenantStore.slug ?? '');

const order = ref<Order | null>(null);
const loading = ref(true);

onMounted(async () => {
  if (!tenantStore.slug) {
    loading.value = false;
    throw createError({ statusCode: 404, statusMessage: 'Заказ не найден' });
  }
  // Гостевой токен из ссылки (?token=...): работает на другом устройстве.
  const queryToken = route.query['token'];
  const guestToken = typeof queryToken === 'string' && queryToken.length > 0 ? queryToken : undefined;
  order.value = await orders.loadById(String(route.params['id'] ?? ''), { guestToken });
  loading.value = false;
  if (!order.value) {
    throw createError({ statusCode: 404, statusMessage: 'Заказ не найден' });
  }
  // Токен сохранён локально — убираем из адреса, чтобы не светить его
  // в истории браузера и при шаринге ссылки.
  if (guestToken) {
    void router.replace({ path: route.path });
  }
});
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/client/orders" class="text-sm text-brand">← Все заказы</NuxtLink>

    <AppSkeleton v-if="loading" :lines="4" class="mt-4" />

    <article v-else-if="order" class="card mt-3 flex flex-col gap-4 p-4" data-testid="order-detail">
      <header class="flex items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-semibold text-ink-1">Заказ №{{ order.number }}</h1>
          <p class="text-xs text-ink-3">{{ formatDateTime(order.createdAt) }}</p>
        </div>
        <AppBadge :label="ORDER_STATUS_META[order.status].label" :tone="ORDER_STATUS_META[order.status].tone" />
      </header>

      <OrderStatusTimeline :status="order.status" />

      <ul class="divide-y divide-line text-sm">
        <li v-for="(item, index) in order.items" :key="`${item.productId}-${index}`" class="flex items-center justify-between gap-2 py-2">
          <span class="text-ink-1">{{ item.name }} ×{{ item.quantity }}</span>
          <AppMoney :amount="item.unitPrice * item.quantity" />
        </li>
      </ul>

      <dl class="space-y-1 border-t border-line pt-3 text-sm">
        <div class="flex justify-between">
          <dt class="text-ink-3">Способ</dt>
          <dd>{{ order.channel === 'delivery' ? 'Доставка' : 'Самовывоз' }}</dd>
        </div>
        <div v-if="order.discount > 0" class="flex justify-between text-success">
          <dt>Скидка</dt>
          <dd>−<AppMoney :amount="order.discount" /></dd>
        </div>
        <div class="flex justify-between text-base font-semibold">
          <dt>Итого</dt>
          <dd data-testid="order-total"><AppMoney :amount="order.total" /></dd>
        </div>
      </dl>
    </article>
  </div>
</template>