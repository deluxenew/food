<template>
  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
    <SubscriptionPlanCard
      v-for="plan in plans"
      :key="plan.id"
      :plan="plan"
      :current="plan.id === currentPlanId"
      @select="emit('select', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import type { SubscriptionPlan, SubscriptionPlanId } from '../../../types/domains/payments';

defineProps<{
  plans: SubscriptionPlan[];
  currentPlanId?: SubscriptionPlanId | null;
}>();

const emit = defineEmits<{
  select: [planId: SubscriptionPlanId];
}>();
</script>