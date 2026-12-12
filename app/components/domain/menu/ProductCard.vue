<template>
  <div class="card card-hover flex flex-col gap-2 p-4" data-testid="product-card">
    <div class="flex items-start justify-between gap-2">
      <h3 class="text-sm font-semibold text-ink-1">
        <NuxtLink :to="`/client/menu/${product.slug}`" class="hover:text-brand" data-testid="product-link">{{ product.name }}</NuxtLink>
      </h3>
      <span v-if="product.tags.length" class="rounded bg-brand-soft px-1.5 py-0.5 text-xs text-brand">
        {{ product.tags[0] }}
      </span>
    </div>
    <p v-if="product.description" class="line-clamp-2 text-xs text-ink-3">{{ product.description }}</p>
    <div class="mt-auto flex items-center justify-between gap-2 pt-2">
      <AppMoney :amount="product.basePrice" class="text-sm font-semibold" />
      <AppButton size="sm" data-testid="add-to-cart" @click="onAdd">В корзину</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useCart } from '../../../composables/useCart';
import { useUiStore } from '../../../stores/ui';
import type { Product } from '../../../types/domains/menu';

const props = defineProps<{
  product: Product;
}>();

const cart = useCart();
const uiStore = useUiStore();

function onAdd(): void {
  cart.addProduct(props.product);
  uiStore.addToast(`${props.product.name} — в корзине`, 'success');
}
</script>