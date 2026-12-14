<template>
  <ClientOnly>
    <div v-if="mockMode" class="flex items-center gap-1.5">
      <span class="hidden text-xs text-ink-3 sm:inline">mock:</span>
      <select
        data-testid="tenant-switch"
        aria-label="Быстрое переключение тенанта (mock-режим)"
        class="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-ink-1 outline-none focus:border-brand"
        :value="tenantStore.slug ?? ''"
        @change="onSwitch"
      >
        <option v-for="tenant in tenants" :key="tenant.slug" :value="tenant.slug">
          {{ tenant.name }}
        </option>
      </select>
    </div>
    <template #fallback><span aria-hidden="true"></span></template>
  </ClientOnly>
</template>

<script setup lang="ts">
/**
 * N5: mock-only быстрое переключение тенанта (dev/demo-инструмент).
 * В real-режиме компонент не рендерится ничего — тенант резолвится из
 * subdomain/cookie/query (docs/tenant-resolution.md).
 *
 * Переключение «живое»: обновляет tenant store и cookie sp_tenant_slug;
 * reactive-ключи useAsyncData (N4) перезагружают данные под новым тенантом.
 */
import { useTenantStore } from '../../stores/tenant';
import { tenantsApi } from '../../services/api/endpoints/tenants';
import { isMockMode } from '../../services/mock/mockMode';
import type { Tenant } from '../../types/domains/tenant';

const tenantStore = useTenantStore();
const mockMode = isMockMode();
const tenants = ref<Tenant[]>([]);

onMounted(async () => {
  if (!mockMode) return;
  try {
    tenants.value = await tenantsApi.list();
  } catch {
    // Список не загрузился — переключатель остаётся пустым, UI не ломаем.
    tenants.value = [];
  }
});

async function onSwitch(event: Event): Promise<void> {
  const slug = (event.target as HTMLSelectElement).value;
  if (!slug || slug === tenantStore.slug) return;
  await tenantStore.loadBySlug(slug);
}
</script>
