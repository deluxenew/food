<template>
  <nav ref="navEl" class="flex gap-2 overflow-x-auto pb-1" aria-label="Категории меню">
    <button
      type="button"
      class="btn btn-sm shrink-0"
      :class="activeCategoryId === null ? 'btn-primary' : 'btn-secondary'"
      data-testid="category-all"
      @click="emit('select', null)"
    >
      <span class="inline-flex" data-testid="category-all-icon">
        <AppIcon :name="ALL_ICON" :size="16" />
      </span>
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
      <!-- testid на нативной обёртке — DOM-гарантия, не завися от fallthrough
           через слои AppIcon → Icon (@iconify/vue). -->
      <span v-if="category.icon" class="inline-flex" :data-testid="`category-icon-${category.slug}`">
        <AppIcon :name="category.icon" :size="16" />
      </span>
      {{ category.name }}
    </button>
  </nav>
</template>

<script setup lang="ts">
/**
 * Навигация по категориям витрины (A7).
 *
 * Чипы: иконка категории (AppIcon 16) перед названием, когда icon задана;
 * «Все» — служебная иконка. Горизонтальный скролл; активный чип автоскролится
 * в видимую зону (inline:'nearest' — только горизонталь, block:'nearest' —
 * без вертикальных прыжков страницы под sticky-полосой).
 */
import { nextTick, ref, watch } from 'vue';
import AppIcon from '../../ui/AppIcon.vue';
import type { Category } from '../../../types/domains/menu';

const props = defineProps<{
  categories: Category[];
  activeCategoryId: string | null;
}>();

const emit = defineEmits<{
  select: [categoryId: string | null];
}>();

/** Служебная иконка чипа «Все» (fluent-color — набор служебных). */
const ALL_ICON = 'fluent-color:receipt-24';

const navEl = ref<HTMLElement | null>(null);

// Автоскролл активного чипа: ищем по slug (testid строится из slug, не из id).
watch(
  () => props.activeCategoryId,
  async (activeId) => {
    await nextTick();
    const container = navEl.value;
    if (!container) return;
    const category = props.categories.find((item) => item.id === activeId);
    const target =
      activeId === null
        ? container.querySelector<HTMLElement>('[data-testid="category-all"]')
        : category
          ? container.querySelector<HTMLElement>(`[data-testid="category-${category.slug}"]`)
          : null;
    target?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  },
);
</script>