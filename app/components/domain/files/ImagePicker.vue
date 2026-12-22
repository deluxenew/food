<template>
  <div class="flex flex-col gap-1">
    <input
      type="file"
      accept="image/png,image/jpeg,image/webp"
      :data-testid="inputTestId"
      class="text-sm text-ink-2"
      :disabled="uploading"
      aria-label="Загрузить изображение"
      @change="onChange"
    />
    <span v-if="uploading" class="text-xs text-ink-3" data-testid="image-picker-uploading">Загрузка…</span>
  </div>
</template>

<script setup lang="ts">
/**
 * Пикер изображения для форм (фаза 4: централизованное хранилище).
 *
 * Выбор файла → мгновенная загрузка через filesApi.upload (реестр тенанта,
 * категория по умолчанию «menu») → эмит готовой записи реестра (`selected`)
 * или текст ошибки (`error`). Превью и хранение imageUrl/imageId — на
 * стороне формы (ImagePicker не владеет состоянием товара).
 *
 * Ошибки backend/mock (413/415) приходят с русским message — показываем его.
 */
import { ref } from 'vue';
import { filesApi } from '../../../services/api/endpoints/files';
import type { FileCategory, FileRecord } from '../../../types/domains/files';

const props = withDefaults(
  defineProps<{
    /** Тенант-владелец записи (X-Tenant-Slug в real-режиме). */
    tenantSlug: string;
    /** Категория реестра (паритет query `category` backend upload). */
    category?: FileCategory;
    /** data-testid инпута (формы задают свой, например product-photo). */
    inputTestId?: string;
  }>(),
  { category: 'menu', inputTestId: 'image-picker-input' },
);

const emit = defineEmits<{
  /** Запись реестра успешно загруженного файла. */
  selected: [record: FileRecord];
  /** null — сброс предыдущей ошибки (старт загрузки), строка — текст ошибки. */
  error: [message: string | null];
}>();

const uploading = ref(false);

async function onChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  // Отмена диалога (пустой выбор) — молча выходим; инпут сброшен в finally,
  // поэтому повторный выбор того же файла снова приведёт к change.
  if (!file) return;
  emit('error', null);
  uploading.value = true;
  try {
    const record = await filesApi.upload(props.tenantSlug, file, props.category);
    emit('selected', record);
  } catch (error) {
    emit('error', error instanceof Error ? error.message : 'Не удалось загрузить файл');
  } finally {
    uploading.value = false;
    input.value = '';
  }
}
</script>
