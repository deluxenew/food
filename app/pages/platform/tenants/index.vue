<script setup lang="ts">
import { useTenantsAdmin } from '../../../composables/domain/platform/useTenantsAdmin';
import TenantTable from '../../../components/domain/platform/TenantTable.vue';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const tenants = useTenantsAdmin();

onMounted(() => {
  void tenants.load();
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Tenants</h1>

    <AppSkeleton v-if="tenants.loading.value && tenants.tenants.value.length === 0" :lines="3" />
    <TenantTable v-else :tenants="tenants.tenants.value" />
  </div>
</template>