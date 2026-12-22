<template>
  <div class="flex flex-col gap-4" data-testid="files-manager">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h1 class="text-xl font-semibold text-ink-1">Файлы</h1>
        <span class="text-sm text-ink-3" data-testid="files-usage">
          Занято: {{ formatBytes(usage.usedBytes) }} · Файлов: {{ usage.fileCount }}
        </span>
      </div>
      <AppButton label="Загрузить файл" data-testid="file-upload-open" @click="openUpload" />
    </div>

    <AppSelect
      v-model="categoryFilter"
      label="Категория"
      :options="filterOptions"
      test-id="file-category-filter"
      class="w-fit"
    />

    <div v-if="error" class="flex items-center gap-3">
      <p class="text-sm text-danger" data-testid="files-error">{{ error }}</p>
      <AppButton variant="secondary" size="sm" label="Повторить" data-testid="files-retry" @click="reload" />
    </div>

    <AppSkeleton v-if="loading" :cards="4" />

    <AppEmptyState
      v-else-if="files.length === 0"
      title="Файлов пока нет"
      description="Загрузите первую — она появится в этом списке и будет доступна товарам."
      data-testid="files-empty"
    />

    <div v-else class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div
        v-for="file in files"
        :key="file.id"
        class="card overflow-hidden"
        data-testid="file-card"
      >
        <img
          :src="file.url"
          :alt="file.originalName ?? 'Загруженное изображение'"
          loading="lazy"
          class="aspect-[4/3] w-full bg-surface-3 object-cover"
        />
        <div class="flex flex-col gap-1 p-3">
          <span class="truncate text-sm font-medium text-ink-1" :title="file.originalName ?? undefined">
            {{ file.originalName ?? 'Без имени' }}
          </span>
          <span class="text-xs text-ink-3">
            {{ categoryLabel(file.category) }} · {{ formatBytes(file.sizeBytes) }} ·
            {{ new Date(file.createdAt).toLocaleDateString('ru-RU') }}
          </span>
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить"
            data-testid="file-delete"
            @click="deleteTarget = file"
          />
        </div>
      </div>
    </div>

    <AppModal :open="uploadOpen" title="Загрузка файла" @close="uploadOpen = false">
      <div class="flex flex-col gap-3">
        <AppSelect
          v-model="uploadCategory"
          label="Категория"
          :options="categoryOptions"
          test-id="file-upload-category"
        />
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium text-ink-2">Файл (JPEG, PNG, WebP — до 5 МБ)</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            data-testid="file-upload-input"
            class="text-ink-2"
            @change="onFileChange"
          />
        </label>
        <p v-if="uploadFile" class="text-xs text-ink-3" data-testid="file-upload-name">
          {{ uploadFile.name }} ({{ formatBytes(uploadFile.size) }})
        </p>
        <p v-if="uploadError" class="text-sm text-danger" data-testid="file-upload-error">{{ uploadError }}</p>
        <div class="flex items-center justify-end gap-2">
          <AppButton variant="ghost" label="Отмена" data-testid="file-upload-cancel" @click="uploadOpen = false" />
          <AppButton
            label="Загрузить"
            :loading="uploading"
            :disabled="uploading || !uploadFile"
            data-testid="file-upload-submit"
            @click="submitUpload"
          />
        </div>
      </div>
    </AppModal>

    <ConfirmDelete
      :open="deleteTarget !== null"
      title="Удалить файл?"
      :description="deleteTarget ? `«${deleteTarget.originalName ?? 'файл'}» будет удалён из хранилища. Ссылки, ссылающиеся на него, перестанут работать.` : ''"
      :loading="deleting"
      @confirm="onDelete"
      @cancel="deleteTarget = null"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * Файловый менеджер тенанта (фаза 4): сетка файлов с фильтром категорий,
 * загрузка в реестр (filesApi.upload), удаление с подтверждением и сводка
 * использования хранилища (основа квоты — фаза 5). Состояние — локальное
 * (страница не переиспользуется в сторах; tenant-reset-плагин не нужен).
 */
import { onMounted, ref, watch } from 'vue';
import { filesApi } from '../../../services/api/endpoints/files';
import { FILE_CATEGORIES, FILE_CATEGORY_LABELS, type FileCategory, type FileRecord, type FileUsage } from '../../../types/domains/files';
import { formatBytes } from '../../../utils/format-bytes';

const props = defineProps<{
  /** Тенант-владелец хранилища (пусто — загрузка откладывается до появления slug). */
  tenantSlug: string;
}>();

const files = ref<FileRecord[]>([]);
const usage = ref<FileUsage>({ usedBytes: 0, fileCount: 0 });
const loading = ref(true);
const error = ref<string | null>(null);
/** '' — все категории (AppSelect оперирует строками). */
const categoryFilter = ref('');

const filterOptions = [
  { value: '', label: 'Все категории' },
  ...FILE_CATEGORIES.map((category) => ({ value: category, label: FILE_CATEGORY_LABELS[category] })),
];

const categoryOptions = FILE_CATEGORIES.map((category) => ({
  value: category,
  label: FILE_CATEGORY_LABELS[category],
}));

function categoryLabel(category: FileCategory): string {
  return FILE_CATEGORY_LABELS[category];
}

function selectedCategory(): FileCategory | undefined {
  return FILE_CATEGORIES.find((value) => value === categoryFilter.value);
}

/** Перечитать список + сводку (фильтр категории уходит в query). */
async function reload(): Promise<void> {
  const slug = props.tenantSlug;
  if (!slug) return;
  loading.value = true;
  error.value = null;
  try {
    const [list, usageResult] = await Promise.all([
      filesApi.list(slug, selectedCategory()),
      filesApi.getUsage(slug),
    ]);
    files.value = list;
    usage.value = usageResult;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Не удалось загрузить файлы';
  } finally {
    loading.value = false;
  }
}

watch(categoryFilter, () => {
  void reload();
});

watch(
  () => props.tenantSlug,
  (slug) => {
    if (slug) void reload();
  },
);

onMounted(() => {
  if (props.tenantSlug) void reload();
});

/* ----------------------------- загрузка файла ----------------------------- */

const uploadOpen = ref(false);
const uploadCategory = ref<string>('menu');
const uploadFile = ref<File | null>(null);
const uploading = ref(false);
const uploadError = ref<string | null>(null);

function openUpload(): void {
  uploadCategory.value = 'menu';
  uploadFile.value = null;
  uploadError.value = null;
  uploadOpen.value = true;
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  uploadFile.value = input.files?.[0] ?? null;
  uploadError.value = null;
  // Сброс инпута — повторный выбор того же файла снова даст change.
  input.value = '';
}

async function submitUpload(): Promise<void> {
  const file = uploadFile.value;
  if (!file) return;
  const category = FILE_CATEGORIES.find((value) => value === uploadCategory.value) ?? 'menu';
  uploading.value = true;
  uploadError.value = null;
  try {
    await filesApi.upload(props.tenantSlug, file, category);
    uploadOpen.value = false;
    await reload();
  } catch (err) {
    uploadError.value = err instanceof Error ? err.message : 'Не удалось загрузить файл';
  } finally {
    uploading.value = false;
  }
}

/* ------------------------------- удаление -------------------------------- */

const deleteTarget = ref<FileRecord | null>(null);
const deleting = ref(false);

async function onDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) return;
  deleting.value = true;
  try {
    await filesApi.remove(props.tenantSlug, target.id);
    deleteTarget.value = null;
    await reload();
  } catch (err) {
    deleteTarget.value = null;
    error.value = err instanceof Error ? err.message : 'Не удалось удалить файл';
  } finally {
    deleting.value = false;
  }
}
</script>
