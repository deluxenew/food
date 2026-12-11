<template>
  <nav class="flex gap-2 overflow-x-auto pb-1" aria-label="Категории меню">
    <button
      type="button"
      class="btn btn-sm shrink-0"
      :class="activeCategoryId === null ? 'btn-primary' : 'btn-secondary'"
      data-testid="category-all"
      @click="emit('select', null)"
    >
      Все
    </button>
    <button
      v-for="category in categories"
      :key="category.id"
      type="button"
      class="btn btn-sm shrink-0"
      :class="activeCategoryId === category.id ? 'btn-primary' : 'btn-secondary'"
      :data-testid="`category-${category.slug}`"
      @click="emit('select', category.id)"
    >
      {{ category.name }}
    </button>
  </nav>
</template>

<script setup lang="ts">
import type { Category } from '../../../types/domains/menu';

defineProps<{
  categories: Category[];
  activeCategoryId: string | null;
}>();

const emit = defineEmits<{
  select: [categoryId: string | null];
}>();
</script>