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

    <div class="flex flex-col gap-1">
      <AppInput
        v-model="slug"
        label="Slug (латиница, дефисы)"
        placeholder="shaurma-kurka"
        test-id="product-slug"
        error="Только a-z, 0-9, дефисы; длина 2–100"
        @update:model-value="slugTouched = true"
      />
      <span v-if="autoSlugEmpty" class="text-xs text-ink-3" data-testid="product-slug-hint">
        Название не транслитерируется в slug — заполните поле вручную (латиница, минимум 2 символа).
      </span>
    </div>

    <label class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Описание</span>
      <textarea
        v-model="description"
        rows="2"
        maxlength="2000"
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
      <AppInput
        v-model="prepTimeInput"
        label="Время приготовления, мин"
        type="number"
        min="1"
        max="180"
        data-testid="product-prep-time"
      />
      <AppInput v-model="weightInput" label="Вес, г" type="number" min="1" data-testid="product-weight" />
    </div>

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="caloriesInput" label="Калорийность, ккал" type="number" min="1" data-testid="product-calories" />
      <AppInput v-model="sortOrderInput" label="Сортировка" type="number" test-id="product-sort-order" />
    </div>

    <AppInput v-model="tagsInput" label="Теги (через запятую, максимум 20)" test-id="product-tags" />

    <!-- Медиа товара (A6): сегмент «Фото | Иконка». Поля независимы: imageUrl
         (фото) и icon (иконка) — оба уходят в payload. -->
    <div class="flex flex-col gap-2">
      <div class="flex items-end justify-between gap-2">
        <div class="flex gap-1 border-b border-line" role="tablist" aria-label="Медиа товара">
          <button
            type="button"
            role="tab"
            :aria-selected="mediaTab === 'photo'"
            data-testid="product-media-photo"
            class="px-3 py-2 text-sm font-medium"
            :class="mediaTab === 'photo' ? 'border-b-2 border-brand text-brand' : 'text-ink-3'"
            @click="mediaTab = 'photo'"
          >
            Фото
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="mediaTab === 'icon'"
            data-testid="product-media-icon"
            class="px-3 py-2 text-sm font-medium"
            :class="mediaTab === 'icon' ? 'border-b-2 border-brand text-brand' : 'text-ink-3'"
            @click="mediaTab = 'icon'"
          >
            Иконка
          </button>
        </div>
        <!-- Превью выбранной иконки — видно на обеих вкладках. -->
        <div v-if="icon" class="flex items-center gap-2 pb-1" data-testid="product-icon-preview">
          <AppIcon :name="icon" :size="24" />
          <span class="text-xs text-ink-3">{{ icon }}</span>
        </div>
      </div>

      <template v-if="mediaTab === 'photo'">
        <!-- Фаза 4: загрузка через реестр файлов (filesApi.upload, категория
             «menu»); форма владеет imageUrl/imageId, пикер — только загрузкой. -->
        <ImagePicker
          :tenant-slug="tenantSlug"
          input-test-id="product-photo"
          @selected="onPhotoSelected"
          @error="onPhotoError"
        />
        <img
          v-if="imageUrl"
          :src="imageUrl"
          :alt="`Превью фото: ${name || 'товар'}`"
          data-testid="product-photo-preview"
          class="h-24 w-24 rounded-lg border border-line object-cover"
        />
        <p v-if="photoError" class="text-sm text-danger" data-testid="product-photo-error">{{ photoError }}</p>
      </template>
      <template v-else>
        <IconPicker v-model="icon" />
        <p class="text-xs text-ink-3">Иконка показывается на витрине, если фото не загружено.</p>
      </template>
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
import { computed, ref, watch } from 'vue';
import { isValidMenuSlug, slugify } from '../../../utils/slugify';
import { formatAmount, toCents } from '../../../utils/money';
import type { Category, Product, ProductPayload } from '../../../types/domains/menu';
import type { FileRecord } from '../../../types/domains/files';

/* Лимиты mirror'ятся с backend DTO (menu.dto.ts): name ≤200, description ≤2000,
 * prepTime 1–180, weight/calories — положительные целые, tags ≤20 × ≤50. */
const NAME_MAX = 200;
const DESCRIPTION_MAX = 2000;
const PREP_TIME_MIN = 1;
const PREP_TIME_MAX = 180;
const TAGS_MAX = 20;
const TAG_MAX = 50;
const PREP_TIME_DEFAULT = 10;

const props = withDefaults(
  defineProps<{
    /** null/undefined — создание; иначе редактирование. */
    product?: Product | null;
    categories: Category[];
    saving?: boolean;
    /** Тенант-владелец загружаемых фото (ImagePicker → filesApi.upload). */
    tenantSlug?: string;
  }>(),
  { product: null, saving: false, tenantSlug: '' },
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
const oldPriceInput = ref(props.product?.oldPrice ? formatAmount(props.product.oldPrice) : '');
const prepTimeInput = ref(String(props.product?.preparationTimeMin ?? PREP_TIME_DEFAULT));
const weightInput = ref(props.product?.weightGrams !== null && props.product?.weightGrams !== undefined ? String(props.product.weightGrams) : '');
const caloriesInput = ref(props.product?.calories !== null && props.product?.calories !== undefined ? String(props.product.calories) : '');
const sortOrderInput = ref(String(props.product?.sortOrder ?? 0));
const tagsInput = ref((props.product?.tags ?? []).join(', '));
const isAvailable = ref(props.product ? !props.product.isStopList : true);
const imageUrl = ref<string | null>(props.product?.imageUrl ?? null);
/**
 * uuid свежей загрузки в этой сессии формы (фаза 4): backend резолвит его
 * в URL живого файла; null (не загружали) → в payload не уходит (не менять).
 */
const imageId = ref<string | null>(null);
/** Иконка (A6): независима от фото; пикер выдаёт только валидные имена subset. */
const icon = ref<string | null>(props.product?.icon ?? null);
/** Вкладка медиа-блока: «Фото» (загрузка, не меняется) или «Иконка» (пикер). */
const mediaTab = ref<'photo' | 'icon'>('photo');
const photoError = ref<string | null>(null);
const slugTouched = ref(Boolean(props.product));
const validationError = ref<string | null>(null);

const categoryOptions = computed(() =>
  props.categories.map((category) => ({ value: category.id, label: category.name })),
);

/** Имя введено, но авто-slug пуст (например, «Ы» → '' — короче 2 символов). */
const autoSlugEmpty = computed(() => !slugTouched.value && !slug.value && name.value.trim().length > 0);

/** Slug авто из названия, пока пользователь не правил его вручную. */
function onNameInput(_value: string): void {
  if (!slugTouched.value) {
    slug.value = slugify(name.value);
  }
}

/** Пустое значение опционального поля → null; нецелое/≤0 → ошибка-строка. */
function parseOptionalPositiveInt(raw: string, fieldName: string): { value: number | null } | { error: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null };
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return { error: `${fieldName} должно быть положительным целым числом (или пустым)` };
  }
  return { value: parsed };
}

/** Фото (фаза 4): ImagePicker загрузил файл в реестр → превью + imageId в payload. */
function onPhotoSelected(record: FileRecord): void {
  photoError.value = null;
  imageUrl.value = record.url;
  imageId.value = record.id;
}

/** Ошибка загрузки фото (413/415 и пр.) — текст под полем; null — сброс. */
function onPhotoError(message: string | null): void {
  photoError.value = message;
}

function onSubmit(): void {
  validationError.value = null;
  const trimmedName = name.value.trim();
  const trimmedSlug = slug.value.trim();

  if (!trimmedName) {
    validationError.value = 'Укажите название товара';
    return;
  }
  if (trimmedName.length > NAME_MAX) {
    validationError.value = `Название — не длиннее ${NAME_MAX} символов`;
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

  const trimmedDescription = description.value.trim();
  if (trimmedDescription.length > DESCRIPTION_MAX) {
    validationError.value = `Описание — не длиннее ${DESCRIPTION_MAX} символов`;
    return;
  }

  const priceCents = toCents(priceInput.value);
  if (priceCents <= 0) {
    validationError.value = 'Цена должна быть больше нуля';
    return;
  }

  const oldPriceCents = oldPriceInput.value.trim() ? toCents(oldPriceInput.value) : null;
  // Инвариант backend (menu.service assertOldPrice): старая цена строго больше текущей.
  if (oldPriceCents !== null && oldPriceCents <= priceCents) {
    validationError.value = 'Старая цена должна быть больше текущей';
    return;
  }

  const prepTime = Number.parseInt(prepTimeInput.value, 10);
  if (!Number.isFinite(prepTime) || prepTime < PREP_TIME_MIN || prepTime > PREP_TIME_MAX) {
    validationError.value = `Время приготовления — целое от ${PREP_TIME_MIN} до ${PREP_TIME_MAX} минут`;
    return;
  }

  const weightResult = parseOptionalPositiveInt(weightInput.value, 'Вес');
  if ('error' in weightResult) {
    validationError.value = weightResult.error;
    return;
  }
  const caloriesResult = parseOptionalPositiveInt(caloriesInput.value, 'Калорийность');
  if ('error' in caloriesResult) {
    validationError.value = caloriesResult.error;
    return;
  }

  const sortOrder = Number.parseInt(sortOrderInput.value, 10);
  const tags = tagsInput.value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
  if (tags.length > TAGS_MAX) {
    validationError.value = `Тегов — не больше ${TAGS_MAX}`;
    return;
  }
  if (tags.some((tag) => tag.length > TAG_MAX)) {
    validationError.value = `Каждый тег — не длиннее ${TAG_MAX} символов`;
    return;
  }

  emit('submit', {
    categoryId: categoryId.value,
    name: trimmedName,
    slug: trimmedSlug,
    description: trimmedDescription || null,
    priceCents,
    oldPriceCents,
    imageUrl: imageUrl.value,
    // undefined (не загружали) — backend не трогает фото; uuid — резолвит его.
    imageId: imageId.value ?? undefined,
    // Строка — установить, null — очистить (backend patch-семантика, mappers).
    icon: icon.value,
    preparationTimeMin: prepTime,
    weightGrams: weightResult.value,
    calories: caloriesResult.value,
    isAvailable: isAvailable.value,
    sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
    tags,
  });
}
</script>