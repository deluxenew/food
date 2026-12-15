<template>
  <label class="flex flex-col gap-1 text-sm">
    <span v-if="label" class="font-medium text-ink-2">{{ label }}</span>
    <select
      :value="model"
      :data-testid="testId"
      class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
      @change="onChange"
    >
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option v-for="option in options" :key="option.value" :value="option.value">
        {{ option.label }}
      </option>
    </select>
    <span v-if="error" class="text-xs text-danger">{{ error }}</span>
  </label>
</template>

<script setup lang="ts">
export interface SelectOption {
  value: string;
  label: string;
}

const model = defineModel<string>({ default: '' });

withDefaults(
  defineProps<{
    label?: string;
    options: SelectOption[];
    placeholder?: string;
    error?: string;
    /** data-testid на внутреннем <select> (атрибуты иначе попадают на <label>). */
    testId?: string;
  }>(),
  {},
);

function onChange(event: Event): void {
  model.value = (event.target as HTMLSelectElement).value;
}
</script>