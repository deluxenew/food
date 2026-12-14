<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useAuthStore } from '../../../stores/auth';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { useMyOrders } from '../../../composables/domain/orders/useMyOrders';
import { ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import { isMockMode } from '../../../services/mock/mockMode';
import { formatDateTime } from '../../../utils/dates';
import OrderList from '../../../components/domain/orders/OrderList.vue';

definePageMeta({ layout: 'client' });

const tenantStore = useTenantStore();
const auth = useAuthStore();
const orders = useOrders(() => tenantStore.slug ?? '');
const myOrders = useMyOrders(() => tenantStore.slug ?? '');

// Real backend: GET /orders доступен только персоналу — гость не тянет список.
const needsAuth = computed(() => !isMockMode() && !auth.isAuthenticated);
// Клиент в real-режиме: списка у backend нет — рендерим локальный реестр
// (TODO: GET /orders/my, см. docs/api-contracts.md).
const isClientReal = computed(() => !isMockMode() && auth.role === 'client');
const statusMeta = ORDER_STATUS_META;

onMounted(() => {
  auth.hydrate();
  if (!tenantStore.slug) return;
  if (isClientReal.value) {
    void myOrders.load();
    return;
  }
  if (!needsAuth.value) {
    void orders.load();
  }
});

// R3-4: смена тенанта — перезагружаем список под новый тенант. Плагин
// tenant-reset (P2-2/N4) успевает очистить стор до этого watch; client-real
// перечитывает локальный реестр нового тенанта, иначе — список заказов.
// Пустой slug пропускаем: без тенанта middleware редиректит на /tenant-required.
watch(
  () => tenantStore.slug,
  (slug, prev) => {
    if (!slug || slug === prev) return;
    if (isClientReal.value) {
      void myOrders.load();
      return;
    }
    if (!needsAuth.value) {
      void orders.load();
    }
  },
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between">
      <h1 class="text-xl font-semibold text-ink-1">Мои заказы</h1>
      <NuxtLink to="/client/menu" class="text-sm text-brand">← В меню</NuxtLink>
    </div>

    <AppEmptyState
      v-if="needsAuth"
      title="Нужен вход"
      description="История заказов доступна после входа. Гость может отследить конкретный заказ по ссылке из подтверждения."
    >
      <template #action>
        <NuxtLink to="/client/login" class="btn btn-primary">Войти</NuxtLink>
      </template>
    </AppEmptyState>

    <!-- Клиент в real-режиме: локальный реестр заказов, созданных в этом браузере. -->
    <div v-else-if="isClientReal" class="flex flex-col gap-2">
      <AppSkeleton v-if="myOrders.loading.value" :lines="3" :height="64" />
      <AppEmptyState
        v-else-if="myOrders.records.value.length === 0"
        title="Заказов пока нет"
        description="Здесь появятся заказы, оформленные в этом браузере."
      />
      <NuxtLink
        v-for="record in myOrders.records.value"
        :key="record.id"
        :to="`/client/orders/${record.id}`"
        class="card flex items-center justify-between gap-3 p-4 hover:border-brand"
        data-testid="my-order-card"
      >
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold text-ink-1">Заказ №{{ record.number }}</span>
            <AppBadge :label="statusMeta[record.status].label" :tone="statusMeta[record.status].tone" />
          </div>
          <p class="mt-1 truncate text-xs text-ink-3">{{ record.itemsSummary }}</p>
          <p class="mt-1 text-xs text-ink-3">{{ formatDateTime(record.createdAt) }}</p>
        </div>
        <AppMoney :amount="record.total" class="shrink-0 text-sm font-semibold" />
      </NuxtLink>
    </div>

    <OrderList
      v-else
      :orders="orders.orders.value"
      :loading="orders.loading.value"
      link-to="/client/orders/"
    />
  </div>
</template>
