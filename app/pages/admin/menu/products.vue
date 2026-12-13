<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenu } from '../../../composables/domain/menu/useMenu';
import StopListToggle from '../../../components/domain/menu/StopListToggle.vue';
import type { TableColumn } from '../../../types/common';
import type { Product } from '../../../types/domains/menu';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const menu = useMenu(computed(() => tenantStore.slug ?? ''));

const columns: TableColumn[] = [
  { key: 'name', label: 'Товар' },
  { key: 'category', label: 'Категория' },
  { key: 'price', label: 'Цена' },
  { key: 'status', label: 'Stop-list' },
];

onMounted(async () => {
  if (!tenantStore.slug) return;
  // Админу нужны все товары, включая stop-list и скрытые.
  menu.store.setFilters({ categoryId: null, search: '', onlyAvailable: false, maxPrice: null });
  await menu.loadProducts(tenantStore.slug);
  await menu.loadCategories(tenantStore.slug);
});

const products = computed(() => menu.store.products);

const rows = computed<Array<Record<string, unknown>>>(() =>
  products.value.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.categoryId,
    price: product.basePrice,
    product,
  })),
);

function categoryLabel(categoryId: string): string {
  return menu.store.categoryById(categoryId)?.name ?? '—';
}

function onToggled(_product: Product): void {
  if (tenantStore.slug) {
    void menu.loadProducts(tenantStore.slug);
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Товары</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="products-table">
      <template #cell-price="{ value }">
        <AppMoney :amount="Number(value ?? 0)" />
      </template>
      <template #cell-category="{ value }">
        {{ categoryLabel(String(value ?? '')) }}
      </template>
      <template #cell-status="{ row }">
        <StopListToggle :product="row['product'] as Product" @toggled="onToggled" />
      </template>
    </AppTable>
  </div>
</template>