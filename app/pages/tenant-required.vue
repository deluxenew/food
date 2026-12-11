<script setup lang="ts">
import { tenantsApi } from '../services/api/endpoints/tenants';
import TenantStatusBadge from '../components/domain/tenant/TenantStatusBadge.vue';
import type { Tenant } from '../types/domains/tenant';

definePageMeta({ layout: 'blank' });

const route = useRoute();
const tenants = ref<Tenant[]>([]);
const loading = ref(true);

const requestedSlug = computed(() => {
  const raw = route.query['requestedSlug'];
  return typeof raw === 'string' ? raw : null;
});

onMounted(async () => {
  try {
    tenants.value = await tenantsApi.list();
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="w-full">
    <h1 class="text-lg font-semibold text-ink-1">Выберите точку</h1>
    <p v-if="requestedSlug" class="mt-1 text-sm text-danger" data-testid="tenant-not-found">
      Тенант «{{ requestedSlug }}» не найден.
    </p>
    <p v-else class="mt-1 text-sm text-ink-3">Откройте витрину нужной точки.</p>

    <AppSkeleton v-if="loading" :lines="3" class="mt-4" />

    <ul v-else class="mt-4 flex flex-col gap-2">
      <li v-for="tenant in tenants" :key="tenant.id">
        <NuxtLink
          :to="{ path: '/', query: { tenant: tenant.slug } }"
          class="card flex items-center justify-between gap-3 p-3 hover:border-brand"
          data-testid="tenant-choice"
        >
          <div>
            <p class="text-sm font-semibold text-ink-1">{{ tenant.name }}</p>
            <p class="text-xs text-ink-3">{{ tenant.slug }}</p>
          </div>
          <TenantStatusBadge :status="tenant.status" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>