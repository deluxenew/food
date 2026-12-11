<template>
  <span class="tabular-nums" :class="className">{{ formatted }}</span>
</template>

<script setup lang="ts">
import { formatMoney } from '../../utils/money';
import type { MoneyCents } from '../../types/common';

const props = withDefaults(
  defineProps<{
    amount: MoneyCents;
    currency?: string;
    className?: string;
  }>(),
  { className: '' },
);

const formatted = computed(() => formatMoney(props.amount, props.currency));
</script>