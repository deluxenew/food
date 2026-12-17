<template>
  <div>
    <!-- Скелетон-сетка (A8): геометрия совпадает с реальной сеткой карточек —
         без layout shift при загрузке меню. -->
    <AppSkeleton v-if="loading" :cards="6" />

    <AppEmptyState
      v-else-if="products.length === 0"
      icon="fluent-color:search-visual-24"
      data-testid="menu-empty"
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