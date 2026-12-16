<template>
  <AppBadge :label="meta.label" :tone="meta.tone" />
</template>

<script setup lang="ts">
import type { BadgeTone } from '../../../types/common';
import type { DeliveryAssignmentStatus } from '../../../types/domains/delivery';

const props = defineProps<{
  status: DeliveryAssignmentStatus;
}>();

const meta = computed<{ label: string; tone: BadgeTone }>(() => {
  const map: Record<DeliveryAssignmentStatus, { label: string; tone: BadgeTone }> = {
    waiting: { label: 'Ждёт курьера', tone: 'neutral' },
    assigned: { label: 'Назначен', tone: 'info' },
    picked_up: { label: 'Забран', tone: 'warning' },
    delivering: { label: 'В доставке', tone: 'warning' },
    delivered: { label: 'Доставлен', tone: 'success' },
    failed: { label: 'Не доставлен', tone: 'danger' },
  };
  return map[props.status];
});
</script>