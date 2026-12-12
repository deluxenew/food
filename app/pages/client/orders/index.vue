<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useAuthStore } from '../../../stores/auth';
import { useOrders } from '../../../composables/domain/orders/useOrders';
import { isMockMode } from '../../../services/mock/mockMode';
import OrderList from '../../../components/domain/orders/OrderList.vue';

definePageMeta({ layout: 'client' });

const tenantStore = useTenantStore();
const auth = useAuthStore();
const orders = useOrders(tenantStore.slug ?? '');

// Real backend: GET /orders доступен только персоналу — гость не тянет список.
const needsAuth = computed(() => !isMockMode() && !auth.isAuthenticated);

onMounted(() => {
  auth.hydrate();
  if (tenantStore.slug && !needsAuth.value) {
    void orders.load();
  }
});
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

    <OrderList
      v-else
      :orders="orders.orders.value"
      :loading="orders.loading.value"
      link-to="/client/orders/"
    />
  </div>
</template>