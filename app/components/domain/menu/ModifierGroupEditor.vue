<template>
  <form class="flex flex-col gap-3" data-testid="modifier-form" @submit.prevent="onSubmit">
    <AppInput
      v-model="name"
      label="Название группы"
      placeholder="Добавки"
      required
      test-id="modifier-name"
    />

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput
        v-model="maxSelectInput"
        label="Сколько вариантов выбрать"
        type="number"
        min="1"
        test-id="modifier-max-select"
      />
      <label class="flex items-center gap-2 text-sm text-ink-2">
        <input v-model="isRequired" type="checkbox" data-testid="modifier-required" />
        Обязательная группа
      </label>
    </div>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="modifier-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        :label="group ? 'Сохранить' : 'Создать группу'"
        :loading="saving"
        :disabled="saving"
        data-testid="modifier-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="modifier-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import type { ModifierGroup, ModifierPayload } from '../../../types/domains/menu';

const props = withDefaults(
  defineProps<{
    group?: ModifierGroup | null;
    saving?: boolean;
  }>(),
  { group: null, saving: false },
);

const emit = defineEmits<{
  submit: [payload: ModifierPayload];
  cancel: [];
}>();

const name = ref(props.group?.name ?? '');
const isRequired = ref(props.group?.required ?? false);
const maxSelectInput = ref(String(props.group?.maxSelections ?? 1));
const validationError = ref<string | null>(null);

function onSubmit(): void {
  validationError.value = null;
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    validationError.value = 'Укажите название группы';
    return;
  }

  const maxSelect = Number.parseInt(maxSelectInput.value, 10);
  if (!Number.isFinite(maxSelect) || maxSelect < 1) {
    validationError.value = 'Количество вариантов должно быть не меньше 1';
    return;
  }

  emit('submit', { name: trimmedName, isRequired: isRequired.value, maxSelect });
}
</script>