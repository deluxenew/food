<template>
  <ol class="flex flex-wrap gap-1" data-testid="order-timeline">
    <li
      v-for="(step, index) in steps"
      :key="step"
      class="flex items-center gap-1 text-xs"
      :class="index <= activeIndex ? 'text-brand font-medium' : 'text-ink-3'"
    >
      <span
        class="flex h-5 w-5 items-center justify-center rounded-full border"
        :class="index <= activeIndex ? 'border-brand bg-brand-soft' : 'border-line'"
      >
        {{ index + 1 }}
      </span>
      {{ meta[step].label }}
      <span v-if="index < steps.length - 1" class="mx-1 text-ink-3">→</span>
    </li>
    <li v-if="status === 'cancelled'" class="text-xs font-medium text-danger">Заказ отменён</li>
  </ol>
</template>

<script setup lang="ts">
import { ORDER_STATUS_FLOW, ORDER_STATUS_META } from '../../../composables/domain/orders/useOrderStatus';
import type { OrderStatus } from '../../../types/domains/orders';

const props = defineProps<{
  status: OrderStatus;
}>();

const steps = ORDER_STATUS_FLOW;
const meta = ORDER_STATUS_META;

const activeIndex = computed(() => {
  if (props.status === 'cancelled') return -1;
  return steps.indexOf(props.status);
});
</script>