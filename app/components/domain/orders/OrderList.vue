<template>
  <div>
    <AppSkeleton v-if="loading" :lines="3" :height="64" />

    <AppEmptyState v-else-if="orders.length === 0" title="Заказов пока нет" description="Оформите первый заказ в меню." />

    <div v-else class="flex flex-col gap-2">
      <OrderCard v-for="order in orders" :key="order.id" :order="order" :link-to="linkTo" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Order } from '../../../types/domains/orders';

withDefaults(
  defineProps<{
    orders: Order[];
    loading?: boolean;
    linkTo?: string;
  }>(),
  {},
);
</script>