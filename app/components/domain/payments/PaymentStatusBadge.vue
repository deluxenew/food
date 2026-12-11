<template>
  <AppBadge :label="meta.label" :tone="meta.tone" />
</template>

<script setup lang="ts">
import type { BadgeTone } from '../../../types/common';
import type { PaymentStatus } from '../../../types/domains/payments';

const props = defineProps<{
  status: PaymentStatus;
}>();

const meta = computed<{ label: string; tone: BadgeTone }>(() => {
  const map: Record<PaymentStatus, { label: string; tone: BadgeTone }> = {
    pending: { label: 'Ожидает', tone: 'warning' },
    succeeded: { label: 'Оплачен', tone: 'success' },
    failed: { label: 'Ошибка', tone: 'danger' },
    refunded: { label: 'Возврат', tone: 'neutral' },
  };
  return map[props.status];
});
</script>