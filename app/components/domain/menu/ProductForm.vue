<template>
  <form class="flex flex-col gap-3" data-testid="product-form" @submit.prevent="onSubmit">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput
        v-model="name"
        label="Название"
        required
        test-id="product-name"
        @update:model-value="onNameInput"
      />
      <AppSelect
        v-model="categoryId"
        label="Категория"
        :options="categoryOptions"
        required
        test-id="product-category"
      />
    </div>

    <AppInput
      v-model="slug"
      label="Slug (латиница, дефисы)"
      placeholder="shaurma-kurka"
      test-id="product-slug"
      error="Только a-z, 0-9, дефисы; длина 2–100"
      @update:model-value="slugTouched = true"
    />

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Описание</span>
      <textarea
        v-model="description"
        rows="2"
        data-testid="product-description"
        class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
      />
    </label>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput
        v-model="priceInput"
        label="Цена, ₽"
        type="text"
        inputmode="decimal"
        required
        test-id="product-price"
      />
      <AppInput
        v-model="oldPriceInput"
        label="Старая цена, ₽ (если есть)"
        type="text"
        inputmode="decimal"
        test-id="product-old-price"
      />
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="sortOrderInput" label="Сортировка" type="number" test-id="product-sort-order" />
      <AppInput v-model="tagsInput" label="Теги (через запятую)" test-id="product-tags" />
    </div>

    <label class="flex items-center gap-2 text-sm text-ink-2">
      <input v-model="isAvailable" type="checkbox" data-testid="product-available" />
      Доступен на витрине
    </label>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="product-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        :label="product ? 'Сохранить' : 'Создать товар'"
        :loading="saving"
        :disabled="saving"
        data-testid="product-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="product-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { isValidMenuSlug, slugify } from '../../../utils/slugify';
import { formatAmount, toCents } from '../../../utils/money';
import type { Category, Product, ProductPayload } from '../../../types/domains/menu';

const props = withDefaults(
  defineProps<{
    /** null/undefined — создание; иначе редактирование. */
    product?: Product | null;
    categories: Category[];
    saving?: boolean;
  }>(),
  { product: null, saving: false },
);

const emit = defineEmits<{
  submit: [payload: ProductPayload];
  cancel: [];
}>();

const name = ref(props.product?.name ?? '');
// Категории могут догружаться после открытия формы — дефолт реактивен.
const categoryId = ref(props.product?.categoryId ?? '');
watch(
  () => props.categories,
  (list) => {
    if (!categoryId.value && list[0]) categoryId.value = list[0].id;
  },
  { immediate: true },
);
const slug = ref(props.product?.slug ?? '');
const description = ref(props.product?.description ?? '');
const priceInput = ref(props.product ? formatAmount(props.product.basePrice) : '');
// Доменный Product не хранит старую цену — при редактировании поле пустое.
const oldPriceInput = ref('');
const sortOrderInput = ref(String(props.product?.sortOrder ?? 0));
const tagsInput = ref((props.product?.tags ?? []).join(', '));
const isAvailable = ref(props.product ? !props.product.isStopList : true);
const slugTouched = ref(Boolean(props.product));
const validationError = ref<string | null>(null);

const categoryOptions = computed(() =>
  props.categories.map((category) => ({ value: category.id, label: category.name })),
);

/** Slug авто из названия, пока пользователь не правил его вручную. */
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
    validationError.value = 'Укажите название товара';
    return;
  }
  if (!categoryId.value) {
    validationError.value = 'Выберите категорию';
    return;
  }
  if (!isValidMenuSlug(trimmedSlug)) {
    validationError.value = 'Slug должен быть 2–100 символов: латиница, цифры, дефисы';
    return;
  }

  const priceCents = toCents(priceInput.value);
  if (priceCents <= 0) {
    validationError.value = 'Цена должна быть больше нуля';
    return;
  }

  const oldPriceCents = oldPriceInput.value.trim() ? toCents(oldPriceInput.value) : null;
  if (oldPriceCents !== null && oldPriceCents > priceCents) {
    validationError.value = 'Старая цена не может быть больше текущей';
    return;
  }

  const sortOrder = Number.parseInt(sortOrderInput.value, 10);
  const tags = tagsInput.value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);

  emit('submit', {
    categoryId: categoryId.value,
    name: trimmedName,
    slug: trimmedSlug,
    description: description.value.trim() || null,
    priceCents,
    oldPriceCents,
    imageUrl: props.product?.imageUrl ?? null,
    isAvailable: isAvailable.value,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    tags,
  });
}
</script>