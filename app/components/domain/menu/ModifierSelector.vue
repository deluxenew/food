<template>
  <fieldset class="rounded-card border border-line p-3">
    <legend class="px-1 text-xs font-medium text-ink-2">
      {{ group.name }}
      <span v-if="group.required" class="text-danger">*</span>
    </legend>
    <div class="mt-1 flex flex-col gap-1">
      <label
        v-for="option in group.options"
        :key="option.id"
        class="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-sm hover:bg-surface-3"
      >
        <span class="flex items-center gap-2">
          <input
            :type="group.selectionType === 'single' ? 'radio' : 'checkbox'"
            :name="group.id"
            :checked="isChecked(option.id)"
            @change="onToggle(option)"
          />
          {{ option.name }}
        </span>
        <span v-if="option.priceDelta !== 0" class="text-xs text-ink-3">
          <AppMoney :amount="option.priceDelta" />
        </span>
      </label>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import type { ModifierGroup, ModifierOption } from '../../../types/domains/menu';
import type { CartModifier } from '../../../types/domains/orders';

const props = defineProps<{
  group: ModifierGroup;
}>();

const model = defineModel<CartModifier[]>({ default: () => [] });

function isChecked(optionId: string): boolean {
  return model.value.some((modifier) => modifier.optionId === optionId);
}

function onToggle(option: ModifierOption): void {
  if (props.group.selectionType === 'single') {
    // modifierId нужен backend-контракту заказов (пары modifierId/optionId).
    model.value = [{ modifierId: props.group.id, optionId: option.id, name: option.name, priceDelta: option.priceDelta }];
    return;
  }
  const next = isChecked(option.id)
    ? model.value.filter((modifier) => modifier.optionId !== option.id)
    : [
        ...model.value,
        { modifierId: props.group.id, optionId: option.id, name: option.name, priceDelta: option.priceDelta },
      ];
  model.value = next.slice(0, props.group.maxSelections);
}
</script>