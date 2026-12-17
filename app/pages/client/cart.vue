<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import { useCart } from '../../composables/useCart';
import CartSummary from '../../components/domain/orders/CartSummary.vue';
import CheckoutForm from '../../components/domain/orders/CheckoutForm.vue';
import type { Order } from '../../types/domains/orders';

definePageMeta({ layout: 'client' });

const tenantStore = useTenantStore();
const cart = useCart();
const router = useRouter();

function onSubmitted(order: Order): void {
  void router.push(`/client/orders/${order.id}`);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Корзина</h1>

    <ClientOnly>
      <AppEmptyState
        v-if="cart.isEmpty.value"
        icon="fluent-color:food-24"
        data-testid="cart-empty"
        title="Корзина пуста"
        description="Добавьте товары из меню, чтобы оформить заказ."
      >
        <template #action>
          <NuxtLink to="/client/menu" class="btn btn-primary">Перейти в меню</NuxtLink>
        </template>
      </AppEmptyState>

      <div v-else class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CartSummary :items="cart.items.value" />
        <CheckoutForm
          v-if="tenantStore.slug"
          :tenant-slug="tenantStore.slug"
          @submitted="onSubmitted"
        />
      </div>

      <template #fallback>
        <AppSkeleton :lines="3" :height="72" />
      </template>
    </ClientOnly>
  </div>
</template>