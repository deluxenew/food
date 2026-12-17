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
      <span v-if="autoSlugEmpty" class="text-xs text-ink-3" data-testid="category-slug-hint">
        Название не транслитерируется в slug — заполните поле вручную (латиница, минимум 2 символа).
      </span>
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

/** Имя введено, но авто-slug пуст (например, «Ы» → '' — короче 2 символов). */
const autoSlugEmpty = computed(() => !slugTouched.value && !slug.value && name.value.trim().length > 0);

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
  if (trimmedName.length > 200) {
    validationError.value = 'Название — не длиннее 200 символов';
    return;
  }
  if (!isValidMenuSlug(trimmedSlug)) {
    validationError.value = 'Slug должен быть 2–100 символов: латиница, цифры, дефисы';
    return;
  }

  const trimmedDescription = description.value.trim();
  if (trimmedDescription.length > 1000) {
    validationError.value = 'Описание — не длиннее 1000 символов';
    return;
  }

  const sortOrder = Number.parseInt(sortOrderInput.value, 10);

  emit('submit', {
    name: trimmedName,
    slug: trimmedSlug,
    description: trimmedDescription || null,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    isActive: isActive.value,
    // Пикер и валидация формата icon — A5/A6; пока сохраняем существующее значение.
    icon: props.category?.icon ?? null,
  });
}
</script>