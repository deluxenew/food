<template>
  <button
    type="button"
    class="card flex flex-col gap-2 p-4 text-left transition"
    :class="current ? 'border-brand' : 'hover:border-ink-3'"
    :data-testid="`plan-${plan.id}`"
    @click="emit('select', plan.id)"
  >
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-sm font-semibold text-ink-1">{{ plan.name }}</h3>
      <AppBadge v-if="current" label="Текущий" tone="success" />
    </div>
    <p class="text-lg font-bold text-ink-1">
      <AppMoney :amount="plan.pricePerMonth" />
      <span class="text-xs font-normal text-ink-3">/мес</span>
    </p>
    <ul class="space-y-1 text-xs text-ink-2">
      <li v-for="feature in plan.features" :key="feature">✓ {{ feature }}</li>
    </ul>
  </button>
</template>

<script setup lang="ts">
import type { SubscriptionPlan, SubscriptionPlanId } from '../../../types/domains/payments';

defineProps<{
  plan: SubscriptionPlan;
  current?: boolean;
}>();

const emit = defineEmits<{
  select: [planId: SubscriptionPlanId];
}>();
</script>