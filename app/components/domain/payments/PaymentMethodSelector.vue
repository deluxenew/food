<template>
  <fieldset class="rounded-card border border-line p-3">
    <legend class="px-1 text-xs font-medium text-ink-2">Способ оплаты</legend>
    <div class="mt-1 flex flex-col gap-1">
      <label
        v-for="method in methods"
        :key="method.id"
        class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-surface-3"
      >
        <input
          type="radio"
          name="payment-method"
          :value="method.id"
          :checked="model === method.id"
          @change="model = method.id"
        />
        {{ method.label }}
        <span v-if="method.isOnline" class="text-xs text-ink-3">(online)</span>
      </label>
      <p v-if="methods.length === 0" class="px-2 py-1 text-xs text-ink-3">Способы оплаты загружаются…</p>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import type { PaymentMethod } from '../../../types/domains/payments';

defineProps<{
  methods: PaymentMethod[];
}>();

const model = defineModel<string>({ default: '' });
</script>