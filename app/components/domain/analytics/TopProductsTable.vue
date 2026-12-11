<template>
  <AppTable :columns="columns" :rows="rows" row-key="productId" data-testid="top-products-table">
    <template #cell-revenue="{ value }">
      <AppMoney :amount="Number(value ?? 0)" />
    </template>
  </AppTable>
</template>

<script setup lang="ts">
import type { TableColumn } from '../../../types/common';
import type { TopProduct } from '../../../types/domains/analytics';

const props = defineProps<{
  products: TopProduct[];
}>();

const columns: TableColumn[] = [
  { key: 'name', label: 'Товар' },
  { key: 'quantitySold', label: 'Продажено' },
  { key: 'revenue', label: 'Выручка' },
];

const rows = computed<Array<Record<string, string | number | null>>>(() =>
  props.products.map((product) => ({
    productId: product.productId,
    name: product.name,
    quantitySold: product.quantitySold,
    revenue: product.revenue,
  })),
);
</script>