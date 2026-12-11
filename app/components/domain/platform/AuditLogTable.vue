<template>
  <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="audit-log-table">
    <template #cell-action="{ value }">
      <code class="text-xs">{{ value }}</code>
    </template>
    <template #cell-createdAt="{ value }">
      {{ formatDateTime(String(value ?? '')) }}
    </template>
  </AppTable>
</template>

<script setup lang="ts">
import type { TableColumn } from '../../../types/common';
import { formatDateTime } from '../../../utils/dates';
import type { AuditLogEntry } from '../../../types/domains/platform';

const props = defineProps<{
  logs: AuditLogEntry[];
}>();

const columns: TableColumn[] = [
  { key: 'createdAt', label: 'Когда' },
  { key: 'actorEmail', label: 'Кто' },
  { key: 'action', label: 'Действие' },
  { key: 'targetType', label: 'Объект' },
  { key: 'tenantSlug', label: 'Тенант' },
];

const rows = computed<Array<Record<string, string | number | null>>>(() =>
  props.logs.map((log) => ({
    id: log.id,
    createdAt: log.createdAt,
    actorEmail: log.actorEmail,
    action: log.action,
    targetType: log.targetType,
    tenantSlug: log.tenantSlug ?? '—',
  })),
);
</script>