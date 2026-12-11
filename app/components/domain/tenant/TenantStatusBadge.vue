<template>
  <AppBadge :label="meta.label" :tone="meta.tone" />
</template>

<script setup lang="ts">
import type { BadgeTone } from '../../../types/common';
import type { TenantStatus } from '../../../types/domains/tenant';

const props = defineProps<{
  status: TenantStatus;
}>();

const meta = computed<{ label: string; tone: BadgeTone }>(() => {
  const map: Record<TenantStatus, { label: string; tone: BadgeTone }> = {
    active: { label: 'Активен', tone: 'success' },
    pending: { label: 'Ожидает', tone: 'warning' },
    suspended: { label: 'Приостановлен', tone: 'danger' },
    archived: { label: 'Архив', tone: 'neutral' },
  };
  return map[props.status];
});
</script>