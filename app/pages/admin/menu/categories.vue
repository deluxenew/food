<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useCategories } from '../../../composables/domain/menu/useCategories';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const categories = useCategories(() => tenantStore.slug ?? '');

onMounted(() => {
  if (tenantStore.slug) {
    void categories.load();
  }
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Категории меню</h1>

    <AppSkeleton v-if="categories.categories.value.length === 0" :lines="3" />

    <div v-else class="card divide-y divide-line">
      <div
        v-for="category in categories.categories.value"
        :key="category.id"
        class="flex items-center justify-between gap-3 p-3"
        data-testid="category-row"
      >
        <div>
          <p class="text-sm font-medium text-ink-1">{{ category.name }}</p>
          <p class="text-xs text-ink-3">{{ category.slug }} · сортировка {{ category.sortOrder }}</p>
        </div>
        <AppBadge :label="category.isActive ? 'Активна' : 'Скрыта'" :tone="category.isActive ? 'success' : 'neutral'" />
      </div>
    </div>

    <p class="text-xs text-ink-3">
      Управление категориями (создание/сортировка) появится вместе с backend CRUD.
    </p>
  </div>
</template>