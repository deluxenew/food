<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenuAdmin } from '../../../composables/domain/menu/useMenuAdmin';
import StopListToggle from '../../../components/domain/menu/StopListToggle.vue';
import ProductForm from '../../../components/domain/menu/ProductForm.vue';
import ConfirmDelete from '../../../components/ui/ConfirmDelete.vue';
import type { TableColumn } from '../../../types/common';
import type { Product, ProductPayload } from '../../../types/domains/menu';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const admin = useMenuAdmin(computed(() => tenantStore.slug ?? ''));

const createOpen = ref(false);
const editing = ref<Product | null>(null);
const deleteTarget = ref<Product | null>(null);

onMounted(() => {
  if (tenantStore.slug) {
    void admin.loadAdmin();
  }
});

const columns: TableColumn[] = [
  { key: 'name', label: 'Товар' },
  { key: 'category', label: 'Категория' },
  { key: 'price', label: 'Цена' },
  { key: 'characteristics', label: 'Характеристики' },
  { key: 'status', label: 'Stop-list' },
  { key: 'actions', label: 'Действия' },
];

const rows = computed<Array<Record<string, unknown>>>(() =>
  admin.products.value.map((product) => ({
    id: product.id,
    name: product.name,
    category: product.categoryId,
    price: product.basePrice,
    product,
  })),
);

function categoryLabel(categoryId: string): string {
  return admin.categories.value.find((category) => category.id === categoryId)?.name ?? '—';
}

/** «15 мин · 300 г · 500 ккал» — только заполненные величины. */
function characteristics(product: Product): string {
  const parts: string[] = [`${product.preparationTimeMin} мин`];
  if (product.weightGrams !== null) parts.push(`${product.weightGrams} г`);
  if (product.calories !== null) parts.push(`${product.calories} ккал`);
  return parts.join(' · ');
}

function openCreate(): void {
  admin.resetAdmin();
  editing.value = null;
  createOpen.value = true;
}

function openEdit(product: Product): void {
  admin.resetAdmin();
  editing.value = product;
  createOpen.value = true;
}

function closeForm(): void {
  createOpen.value = false;
  editing.value = null;
  admin.resetAdmin();
}

async function onSubmit(payload: ProductPayload): Promise<void> {
  const ok = editing.value
    ? await admin.updateProduct(editing.value.id, payload)
    : await admin.createProduct(payload);
  if (ok) closeForm();
}

async function onDelete(): Promise<void> {
  if (!deleteTarget.value) return;
  const ok = await admin.deleteProduct(deleteTarget.value.id);
  if (ok) deleteTarget.value = null;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Товары</h1>
      <AppButton label="Создать товар" data-testid="product-create-open" @click="openCreate" />
    </div>

    <p v-if="admin.error.value && !createOpen" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="admin-error">
      {{ admin.error.value }}
    </p>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="products-table">
      <template #cell-price="{ value }">
        <AppMoney :amount="Number(value ?? 0)" />
      </template>
      <template #cell-characteristics="{ row }">
        {{ characteristics(row['product'] as Product) }}
      </template>
      <template #cell-category="{ value }">
        {{ categoryLabel(String(value ?? '')) }}
      </template>
      <template #cell-status="{ row }">
        <StopListToggle :product="row['product'] as Product" @toggled="void admin.loadAdmin()" />
      </template>
      <template #cell-actions="{ row }">
        <div class="flex items-center gap-2">
          <AppButton
            variant="secondary"
            size="sm"
            label="Изменить"
            :data-testid="`product-edit-${String(row['id'])}`"
            @click="openEdit(row['product'] as Product)"
          />
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить"
            :data-testid="`product-delete-${String(row['id'])}`"
            @click="deleteTarget = row['product'] as Product"
          />
        </div>
      </template>
    </AppTable>

    <AppModal :open="createOpen" :title="editing ? 'Редактировать товар' : 'Новый товар'" @close="closeForm">
      <ProductForm
        :product="editing"
        :categories="admin.categories.value"
        :saving="admin.saving.value"
        :tenant-slug="tenantStore.slug ?? ''"
        @submit="onSubmit"
        @cancel="closeForm"
      />
      <p v-if="admin.error.value" class="mt-3 text-sm text-danger" data-testid="admin-error">
        {{ admin.error.value }}
      </p>
    </AppModal>

    <ConfirmDelete
      :open="deleteTarget !== null"
      title="Удалить товар?"
      :description="deleteTarget ? `«${deleteTarget.name}» исчезнет из меню и витрины.` : ''"
      :loading="admin.saving.value"
      @confirm="onDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>