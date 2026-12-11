<template>
  <div class="flex flex-col gap-1" role="radiogroup" aria-label="Курьер">
    <label
      v-for="courier in couriers"
      :key="courier.id"
      class="flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm"
      :class="model === courier.id ? 'border-brand bg-brand-soft' : 'border-line'"
    >
      <span class="flex items-center gap-2">
        <input
          type="radio"
          name="courier"
          :value="courier.id"
          :checked="model === courier.id"
          :disabled="courier.status === 'offline'"
          @change="model = courier.id"
        />
        {{ courier.name }}
      </span>
      <span class="text-xs text-ink-3">
        {{ COURIER_STATUS_META[courier.status].label }}
        <span v-if="courier.status === 'busy'">· заказов: {{ courier.activeOrders }}</span>
      </span>
    </label>
  </div>
</template>

<script setup lang="ts">
import { COURIER_STATUS_META } from '../../../composables/domain/delivery/useCouriers';
import type { Courier } from '../../../types/domains/delivery';

defineProps<{
  couriers: Courier[];
}>();

const model = defineModel<string>({ default: '' });
</script>