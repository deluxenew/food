<template>
  <div class="card card-hover flex flex-col gap-2 p-4" data-testid="product-card">
    <!-- Медиа-блок (A7/A8): единый сверху, фиксированный aspect-ratio.
         Приоритет: фото > иконка > DEFAULT_ICON (app/utils/product-media.ts).
         Бейдж скидки — поверх медиа (A8), абсолютный слой в relative-обёртке. -->
    <div class="relative aspect-[4/3] overflow-hidden rounded-lg">
      <img
        v-if="media.kind === 'photo'"
        :src="media.imageUrl"
        :alt="product.name"
        loading="lazy"
        data-testid="product-card-image"
        class="h-full w-full object-cover"
      />
      <div
        v-else
        class="flex h-full w-full items-center justify-center bg-brand-soft"
        data-testid="product-card-icon"
      >
        <AppIcon :name="media.iconName" :size="48" />
      </div>
      <span
        v-if="discountPercent !== null"
        class="absolute left-2 top-2 rounded-md bg-danger px-1.5 py-0.5 text-xs font-semibold text-white"
        data-testid="product-discount-badge"
      >
        −{{ discountPercent }}%
      </span>
    </div>

    <div class="flex items-start justify-between gap-2">
      <h3 class="text-sm font-semibold text-ink-1">
        <NuxtLink :to="`/client/menu/${product.slug}`" class="hover:text-brand" data-testid="product-link">{{ product.name }}</NuxtLink>
      </h3>
      <span v-if="product.tags.length" class="rounded bg-brand-soft px-1.5 py-0.5 text-xs text-brand">
        {{ product.tags[0] }}
      </span>
    </div>
    <p v-if="product.description" class="line-clamp-2 text-xs text-ink-3">{{ product.description }}</p>
    <!-- Чипы веса/калорий (A8): нейтральные (bg-surface-3, text-ink-3). -->
    <div v-if="product.weightGrams || product.calories" class="flex flex-wrap gap-1.5">
      <span
        v-if="product.weightGrams"
        class="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-ink-3"
        data-testid="product-weight-chip"
      >
        {{ product.weightGrams }} г
      </span>
      <span
        v-if="product.calories"
        class="rounded bg-surface-3 px-1.5 py-0.5 text-xs text-ink-3"
        data-testid="product-calories-chip"
      >
        {{ product.calories }} ккал
      </span>
    </div>
    <div class="mt-auto flex items-center justify-between gap-2 pt-2">
      <div class="flex items-center gap-2">
        <span v-if="product.oldPrice" data-testid="product-card-old-price" class="text-xs text-ink-3 line-through">
          <AppMoney :amount="product.oldPrice" />
        </span>
        <AppMoney :amount="product.basePrice" class="text-sm font-semibold" />
      </div>
      <AppButton size="sm" data-testid="add-to-cart" @click="onAdd">В корзину</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useCart } from '../../../composables/useCart';
import { useUiStore } from '../../../stores/ui';
import { resolveProductMedia } from '../../../utils/product-media';
import type { Product } from '../../../types/domains/menu';

const props = defineProps<{
  product: Product;
}>();

const cart = useCart();
const uiStore = useUiStore();

const media = computed(() => resolveProductMedia(props.product));

/**
 * процент скидки: N = round((1 − basePrice/oldPrice) · 100).
 * Backend-инвариант (menu.service): oldPrice > basePrice ⇒ N ≥ 1.
 * null — скидки нет (oldPrice отсутствует).
 */
const discountPercent = computed(() => {
  const { basePrice, oldPrice } = props.product;
  if (oldPrice === null) return null;
  return Math.round((1 - basePrice / oldPrice) * 100);
});

function onAdd(): void {
  cart.addProduct(props.product);
  uiStore.addToast(`${props.product.name} — в корзине`, 'success');
}
</script>