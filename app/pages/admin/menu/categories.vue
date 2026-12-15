<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenuAdmin } from '../../../composables/domain/menu/useMenuAdmin';
import CategoryForm from '../../../components/domain/menu/CategoryForm.vue';
import ConfirmDelete from '../../../components/ui/ConfirmDelete.vue';
import type { Category, CategoryPayload } from '../../../types/domains/menu';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const admin = useMenuAdmin(computed(() => tenantStore.slug ?? ''));

const createOpen = ref(false);
const editing = ref<Category | null>(null);
const deleteTarget = ref<Category | null>(null);

onMounted(() => {
  if (tenantStore.slug) {
    void admin.loadAdmin();
  }
});

function openCreate(): void {
  admin.resetAdmin();
  editing.value = null;
  createOpen.value = true;
}

function openEdit(category: Category): void {
  admin.resetAdmin();
  editing.value = category;
  createOpen.value = true;
}

function closeForm(): void {
  createOpen.value = false;
  editing.value = null;
  admin.resetAdmin();
}

async function onSubmit(payload: CategoryPayload): Promise<void> {
  const ok = editing.value
    ? await admin.updateCategory(editing.value.id, payload)
    : await admin.createCategory(payload);
  if (ok) closeForm();
}

async function onDelete(): Promise<void> {
  if (!deleteTarget.value) return;
  const ok = await admin.deleteCategory(deleteTarget.value.id);
  if (ok) deleteTarget.value = null;
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Категории меню</h1>
      <AppButton label="Создать категорию" data-testid="category-create-open" @click="openCreate" />
    </div>

    <!-- Баннер виден только вне модалки (иначе два одинаковых testid). -->
    <p v-if="admin.error.value && !createOpen" class="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" data-testid="admin-error">
      {{ admin.error.value }}
    </p>

    <AppSkeleton v-if="admin.categories.value.length === 0 && admin.loading.value" :lines="3" />

    <div v-else-if="admin.categories.value.length === 0" class="card p-4 text-sm text-ink-3">
      Категорий пока нет — создайте первую.
    </div>

    <div v-else class="card divide-y divide-line">
      <div
        v-for="category in admin.categories.value"
        :key="category.id"
        class="flex items-center justify-between gap-3 p-3"
        :data-testid="`category-row-${category.id}`"
      >
        <div>
          <p class="text-sm font-medium text-ink-1">{{ category.name }}</p>
          <p class="text-xs text-ink-3">{{ category.slug }} · сортировка {{ category.sortOrder }}</p>
        </div>
        <div class="flex items-center gap-2">
          <AppBadge :label="category.isActive ? 'Активна' : 'Скрыта'" :tone="category.isActive ? 'success' : 'neutral'" />
          <AppButton
            variant="secondary"
            size="sm"
            label="Редактировать"
            :data-testid="`category-edit-${category.id}`"
            @click="openEdit(category)"
          />
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить"
            :data-testid="`category-delete-${category.id}`"
            @click="deleteTarget = category"
          />
        </div>
      </div>
    </div>

    <AppModal :open="createOpen" :title="editing ? 'Редактировать категорию' : 'Новая категория'" @close="closeForm">
      <CategoryForm :category="editing" :saving="admin.saving.value" @submit="onSubmit" @cancel="closeForm" />
      <p v-if="admin.error.value" class="mt-3 text-sm text-danger" data-testid="admin-error">
        {{ admin.error.value }}
      </p>
    </AppModal>

    <ConfirmDelete
      :open="deleteTarget !== null"
      title="Удалить категорию?"
      :description="deleteTarget ? `«${deleteTarget.name}» будет удалена. Категории с товарами удалить нельзя — сначала перенесите товары.` : ''"
      :loading="admin.saving.value"
      @confirm="onDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>