<template>
  <label class="flex flex-col gap-1 text-sm">
    <span v-if="label" class="font-medium text-ink-2">{{ label }}</span>
    <input
      :value="model"
      :type="type"
      :placeholder="placeholder"
      :required="required"
      :aria-invalid="invalid || undefined"
      :data-testid="testId"
      class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
      @input="onInput"
    />
    <span v-if="error" class="text-xs text-danger">{{ error }}</span>
  </label>
</template>

<script setup lang="ts">
const model = defineModel<string>({ default: '' });

withDefaults(
  defineProps<{
    label?: string;
    type?: string;
    placeholder?: string;
    required?: boolean;
    error?: string;
    /** data-testid на внутреннем <input> (атрибуты иначе попадают на <label>). */
    testId?: string;
    /** Ошибочное поле: aria-invalid на <input> (атрибут иначе попал бы на <label>). */
    invalid?: boolean;
  }>(),
  {
    type: 'text',
    required: false,
    invalid: false,
  },
);

function onInput(event: Event): void {
  model.value = (event.target as HTMLInputElement).value;
}
</script>