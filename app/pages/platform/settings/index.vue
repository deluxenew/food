<script setup lang="ts">
/**
 * F-SA6: глобальные настройки платформы (B-SA3) — список key-value настроек,
 * типизированный редактор (валюта/цены тарифов/фича-флаги) и удаление.
 */
import { usePlatformSettings } from '../../../composables/domain/platform/usePlatformSettings';
import { useUiStore } from '../../../stores/ui';
import PlatformSettingEditor from '../../../components/domain/platform/PlatformSettingEditor.vue';
import { formatDateTime } from '../../../utils/dates';
import type { PlatformSettingRow } from '../../../types/domains/platform';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const settingsAdmin = usePlatformSettings();
const uiStore = useUiStore();

const editorOpen = ref(false);
const editorSetting = ref<PlatformSettingRow | null>(null);
const saving = ref(false);

const confirmSetting = ref<PlatformSettingRow | null>(null);
const busy = ref(false);

onMounted(() => {
  void settingsAdmin.load();
});

/** Превью значения в списке: строки как есть, остальное — компактный JSON. */
function formatValue(row: PlatformSettingRow): string {
  if (typeof row.value === 'string') return row.value;
  try {
    return JSON.stringify(row.value) ?? '—';
  } catch {
    return '—';
  }
}

function openEditor(row: PlatformSettingRow): void {
  editorSetting.value = row;
  editorOpen.value = true;
}

function closeEditor(): void {
  editorOpen.value = false;
  editorSetting.value = null;
}

async function onSave(value: unknown): Promise<void> {
  const row = editorSetting.value;
  if (!row) return;
  saving.value = true;
  try {
    const updated = await settingsAdmin.setValue(row.key, value);
    if (updated) {
      uiStore.addToast('Настройка сохранена', 'success');
      closeEditor();
    } else {
      uiStore.addToast(settingsAdmin.error.value ?? 'Не удалось сохранить настройку', 'danger');
    }
  } finally {
    saving.value = false;
  }
}

async function onDelete(): Promise<void> {
  const row = confirmSetting.value;
  if (!row) return;
  busy.value = true;
  try {
    const removed = await settingsAdmin.remove(row.key);
    if (removed) {
      uiStore.addToast('Настройка удалена', 'success');
      confirmSetting.value = null;
    } else {
      uiStore.addToast(settingsAdmin.error.value ?? 'Не удалось удалить настройку', 'danger');
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header>
      <h1 class="text-xl font-semibold text-ink-1">Настройки платформы</h1>
      <p class="text-sm text-ink-3">
        Глобальные настройки (B-SA3): валюта биллинга, цены тарифов и фича-флаги.
        Значения валидируются реестром backend — неизвестные ключи не принимаются.
      </p>
    </header>

    <p
      v-if="settingsAdmin.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-settings-error"
    >
      {{ settingsAdmin.error.value }}
    </p>

    <AppSkeleton v-if="settingsAdmin.loading.value && settingsAdmin.settings.value.length === 0" :lines="3" />
    <div v-else class="card divide-y divide-line" data-testid="platform-settings-list">
      <div
        v-for="row in settingsAdmin.settings.value"
        :key="row.key"
        class="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        :data-testid="`platform-setting-row-${row.key}`"
      >
        <div class="min-w-0">
          <code class="text-sm font-medium text-ink-1" data-testid="platform-setting-key">{{ row.key }}</code>
          <p class="truncate text-xs text-ink-3" data-testid="platform-setting-value">{{ formatValue(row) }}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-xs text-ink-3" data-testid="platform-setting-updated">
            {{ formatDateTime(row.updatedAt) }}
          </span>
          <AppButton
            variant="secondary"
            label="Изменить"
            :data-testid="`platform-setting-edit-${row.key}`"
            @click="openEditor(row)"
          />
          <AppButton
            variant="danger"
            label="Удалить"
            :data-testid="`platform-setting-delete-${row.key}`"
            @click="confirmSetting = row"
          />
        </div>
      </div>
      <p v-if="settingsAdmin.settings.value.length === 0" class="px-4 py-6 text-center text-sm text-ink-3">
        Настроек нет
      </p>
    </div>

    <!-- Редактор настройки: типизированные контролы по ключу -->
    <AppModal :open="editorOpen" :title="editorSetting ? `Настройка «${editorSetting.key}»` : 'Настройка'" @close="closeEditor">
      <PlatformSettingEditor v-if="editorSetting" :setting="editorSetting" :saving="saving" @submit="onSave" @cancel="closeEditor" />
    </AppModal>

    <ConfirmDelete
      :open="confirmSetting !== null"
      title="Удалить настройку?"
      :description="confirmSetting ? `Ключ «${confirmSetting.key}» будет удалён; потребители деградируют к встроенным значениям.` : undefined"
      confirm-label="Удалить"
      :loading="busy"
      @cancel="confirmSetting = null"
      @confirm="onDelete"
    />
  </div>
</template>