<template>
  <form class="flex flex-col gap-3" data-testid="category-form" @submit.prevent="onSubmit">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput
        v-model="name"
        label="Название"
        required
        test-id="category-name"
        @update:model-value="onNameInput"
      />
      <AppInput
        v-model="slug"
        label="Slug (латиница, дефисы)"
        placeholder="drinks"
        test-id="category-slug"
        error="Только a-z, 0-9, дефисы; длина 2–100"
        @update:model-value="slugTouched = true"
      />
    </div>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Описание</span>
      <textarea
        v-model="description"
        rows="2"
        maxlength="1000"
        data-testid="category-description"
        class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
      />
    </label>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="sortOrderInput" label="Сортировка" type="number" test-id="category-sort-order" />
      <label class="flex items-center gap-2 text-sm text-ink-2">
        <input v-model="isActive" type="checkbox" data-testid="category-active" />
        Показывать на витрине
      </label>
    </div>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="category-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        :label="category ? 'Сохранить' : 'Создать категорию'"
        :loading="saving"
        :disabled="saving"
        data-testid="category-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="category-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { isValidMenuSlug, slugify } from '../../../utils/slugify';
import type { Category, CategoryPayload } from '../../../types/domains/menu';

const props = withDefaults(
  defineProps<{
    category?: Category | null;
    saving?: boolean;
  }>(),
  { category: null, saving: false },
);

const emit = defineEmits<{
  submit: [payload: CategoryPayload];
  cancel: [];
}>();

const name = ref(props.category?.name ?? '');
const slug = ref(props.category?.slug ?? '');
const description = ref(props.category?.description ?? '');
const sortOrderInput = ref(String(props.category?.sortOrder ?? 0));
const isActive = ref(props.category?.isActive ?? true);
const slugTouched = ref(Boolean(props.category));
const validationError = ref<string | null>(null);

function onNameInput(_value: string): void {
  if (!slugTouched.value) {
    slug.value = slugify(name.value);
  }
}

function onSubmit(): void {
  validationError.value = null;
  const trimmedName = name.value.trim();
  const trimmedSlug = slug.value.trim();

  if (!trimmedName) {
    validationError.value = 'Укажите название категории';
    return;
  }
  if (!isValidMenuSlug(trimmedSlug)) {
    validationError.value = 'Slug должен быть 2–100 символов: латиница, цифры, дефисы';
    return;
  }

  const sortOrder = Number.parseInt(sortOrderInput.value, 10);

  emit('submit', {
    name: trimmedName,
    slug: trimmedSlug,
    description: description.value.trim() || null,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    isActive: isActive.value,
  });
}
</script>