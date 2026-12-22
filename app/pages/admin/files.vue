<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import FileManager from '../../components/domain/files/FileManager.vue';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
</script>

<template>
  <FileManager :tenant-slug="tenantStore.slug ?? ''" />
</template>