<template>
  <nav v-if="totalPages > 1" class="flex items-center gap-1" aria-label="Pagination">
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      :disabled="page <= 1"
      @click="model = page - 1"
    >
      ‹
    </button>
    <button
      v-for="pageNumber in visiblePages"
      :key="pageNumber"
      type="button"
      class="btn btn-sm"
      :class="pageNumber === page ? 'btn-primary' : 'btn-secondary'"
      @click="model = pageNumber"
    >
      {{ pageNumber }}
    </button>
    <button
      type="button"
      class="btn btn-secondary btn-sm"
      :disabled="page >= totalPages"
      @click="model = page + 1"
    >
      ›
    </button>
  </nav>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    page: number;
    totalPages: number;
  }>(),
  {},
);

const model = defineModel<number>({ default: 1 });

/** Окно максимум из 5 страниц вокруг текущей. */
const visiblePages = computed<number[]>(() => {
  const total = props.totalPages;
  const current = props.page;
  const start = Math.max(1, Math.min(current - 2, total - 4));
  const end = Math.min(total, start + 4);
  const pages: number[] = [];
  for (let i = start; i <= end; i += 1) pages.push(i);
  return pages;
});
</script>