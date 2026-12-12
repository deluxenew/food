<template>
  <div>
    <AppSkeleton v-if="loading" :lines="4" :height="72" />

    <AppEmptyState
      v-else-if="products.length === 0"
      title="Товары не найдены"
      description="Попробуйте изменить фильтры или категорию."
    />

    <div v-else class="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <ProductCard v-for="product in products" :key="product.id" :product="product" />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Product } from '../../../types/domains/menu';

defineProps<{
  products: Product[];
  loading?: boolean;
}>();
</script>