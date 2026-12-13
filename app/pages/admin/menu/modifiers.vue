<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenu } from '../../../composables/domain/menu/useMenu';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const menu = useMenu(computed(() => tenantStore.slug ?? ''));

onMounted(async () => {
  if (!tenantStore.slug) return;
  await menu.store.loadModifierGroups(tenantStore.slug);
});

const groups = computed(() => menu.store.modifierGroups);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Модификаторы</h1>

    <AppSkeleton v-if="groups.length === 0" :lines="3" />

    <div v-else class="grid grid-cols-1 gap-3 lg:grid-cols-2">
      <fieldset v-for="group in groups" :key="group.id" class="card p-4" data-testid="modifier-group">
        <legend class="px-1 text-sm font-semibold text-ink-1">
          {{ group.name }}
          <span class="ml-1 text-xs font-normal text-ink-3">
            {{ group.selectionType === 'single' ? 'один из' : 'до' }} {{ group.maxSelections }}
          </span>
        </legend>
        <ul class="mt-2 space-y-1 text-sm">
          <li v-for="option in group.options" :key="option.id" class="flex items-center justify-between gap-2">
            <span class="text-ink-2">{{ option.name }}</span>
            <span class="text-xs text-ink-3">
              <AppMoney v-if="option.priceDelta !== 0" :amount="option.priceDelta" />
              <span v-else>—</span>
            </span>
          </li>
        </ul>
      </fieldset>
    </div>

    <p class="text-xs text-ink-3">
      Редактирование групп модификаторов появится вместе с backend CRUD.
    </p>
  </div>
</template>