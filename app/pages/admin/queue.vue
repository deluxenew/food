<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import QueueBoard from '../../components/domain/queue/QueueBoard.vue';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Очередь кухни</h1>
    <QueueBoard v-if="tenantStore.slug" :tenant-slug="tenantStore.slug" />
  </div>
</template>