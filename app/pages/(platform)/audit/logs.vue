<script setup lang="ts">
import { useAuditLogs } from '../../../composables/domain/platform/useAuditLogs';
import AuditLogTable from '../../../components/domain/platform/AuditLogTable.vue';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const auditLogs = useAuditLogs();

onMounted(() => {
  void auditLogs.load();
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Аудит</h1>

    <AppSkeleton v-if="auditLogs.loading.value && auditLogs.logs.value.length === 0" :lines="4" />
    <AuditLogTable v-else :logs="auditLogs.logs.value" />
  </div>
</template>