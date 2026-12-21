<script setup lang="ts">
/**
 * F-SA8: шаблоны уведомлений платформы (B-SA4′-паритет) — список (сортировка
 * по slug), создание/правка, деактивация/активация и удаление. Потребитель
 * backend send(): деактивированный или удалённый шаблон пропускается с warn-логом.
 */
import { usePlatformTemplates } from '../../../composables/domain/platform/usePlatformTemplates';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import type { BadgeTone, TableColumn } from '../../../types/common';
import type { NotificationChannel, NotificationTemplateRow } from '../../../types/domains/platform';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const STATUS_META: Record<'active' | 'inactive', { label: string; tone: BadgeTone }> = {
  active: { label: 'Активен', tone: 'success' },
  inactive: { label: 'Отключён', tone: 'neutral' },
};

/** Клиент-валидация — паритет templateSlugSchema backend (varchar(100)). */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,99}$/;

const columns: TableColumn[] = [
  { key: 'slug', label: 'Slug' },
  { key: 'title', label: 'Заголовок' },
  { key: 'channels', label: 'Каналы' },
  { key: 'status', label: 'Статус' },
  { key: 'updated', label: 'Обновлён' },
  { key: 'actions', label: 'Действия' },
];

const templatesAdmin = usePlatformTemplates();
const uiStore = useUiStore();

const busy = ref(false);

const rows = computed<Array<Record<string, unknown>>>(() =>
  templatesAdmin.templates.value.map((template) => ({
    id: template.id,
    slug: template.slug,
    title: template.titleTemplate,
    channels: template.channels.join(', '),
    template,
    updated: formatDateTime(template.updatedAt),
  })),
);

function templateOf(row: Record<string, unknown>): NotificationTemplateRow {
  return row['template'] as NotificationTemplateRow;
}

onMounted(() => {
  void templatesAdmin.load();
});

/* ------------------------- создание / правка ------------------------- */

const formOpen = ref(false);
const saving = ref(false);
/** Правка существующего шаблона (null — создание). */
const editing = ref<NotificationTemplateRow | null>(null);

const slugValue = ref('');
const titleValue = ref('');
const bodyValue = ref('');
const channelPush = ref(true);
const channelEmail = ref(false);
const channelSms = ref(false);

interface FormErrors {
  slug?: string;
  title?: string;
  body?: string;
  channels?: string;
}
const formErrors = ref<FormErrors>({});

function selectedChannels(): NotificationChannel[] {
  const result: NotificationChannel[] = [];
  if (channelPush.value) result.push('PUSH');
  if (channelEmail.value) result.push('EMAIL');
  if (channelSms.value) result.push('SMS');
  return result;
}

function openCreate(): void {
  editing.value = null;
  slugValue.value = '';
  titleValue.value = '';
  bodyValue.value = '';
  channelPush.value = true;
  channelEmail.value = false;
  channelSms.value = false;
  formErrors.value = {};
  formOpen.value = true;
}

function openEdit(template: NotificationTemplateRow): void {
  editing.value = template;
  slugValue.value = template.slug;
  titleValue.value = template.titleTemplate;
  bodyValue.value = template.bodyTemplate;
  channelPush.value = template.channels.includes('PUSH');
  channelEmail.value = template.channels.includes('EMAIL');
  channelSms.value = template.channels.includes('SMS');
  formErrors.value = {};
  formOpen.value = true;
}

function closeForm(): void {
  formOpen.value = false;
  editing.value = null;
}

/** Клиент-валидация формы — паритет zod-схемы backend (zodPipe). */
function validate(): FormErrors {
  const errors: FormErrors = {};
  const slug = slugValue.value.trim();
  if (!SLUG_PATTERN.test(slug)) {
    errors.slug = 'Slug: латиница строчная, цифры, подчёркивание, дефис (1–100 символов)';
  } else if (templatesAdmin.templates.value.some((row) => row.slug === slug && row.id !== editing.value?.id)) {
    // Занятый slug — паритет 409 backend (pre-check до запроса).
    errors.slug = 'Шаблон с таким slug уже существует';
  }
  const title = titleValue.value.trim();
  if (title.length < 1 || title.length > 200) {
    errors.title = 'Заголовок: от 1 до 200 символов';
  }
  if (bodyValue.value.length < 1 || bodyValue.value.length > 5000) {
    errors.body = 'Тело: от 1 до 5000 символов';
  }
  if (selectedChannels().length === 0) {
    errors.channels = 'Нужен хотя бы один канал';
  }
  return errors;
}

async function onSubmit(): Promise<void> {
  const errors = validate();
  if (Object.keys(errors).length > 0) {
    formErrors.value = errors;
    return;
  }
  saving.value = true;
  try {
    if (editing.value) {
      const updated = await templatesAdmin.update(editing.value.id, {
        slug: slugValue.value.trim(),
        titleTemplate: titleValue.value.trim(),
        bodyTemplate: bodyValue.value,
        channels: selectedChannels(),
      });
      if (updated) {
        uiStore.addToast('Шаблон сохранён', 'success');
        closeForm();
      } else {
        uiStore.addToast(templatesAdmin.error.value ?? 'Не удалось сохранить шаблон', 'danger');
      }
    } else {
      const created = await templatesAdmin.create({
        slug: slugValue.value.trim(),
        titleTemplate: titleValue.value.trim(),
        bodyTemplate: bodyValue.value,
        channels: selectedChannels(),
      });
      if (created) {
        uiStore.addToast('Шаблон создан', 'success');
        closeForm();
      } else {
        uiStore.addToast(templatesAdmin.error.value ?? 'Не удалось создать шаблон', 'danger');
      }
    }
  } finally {
    saving.value = false;
  }
}

/* --------------------- деактивация и удаление --------------------- */

async function onToggleActive(template: NotificationTemplateRow): Promise<void> {
  busy.value = true;
  try {
    const updated = await templatesAdmin.update(template.id, { isActive: !template.isActive });
    if (updated) {
      uiStore.addToast(updated.isActive ? 'Шаблон активирован' : 'Шаблон деактивирован', 'success');
    } else {
      uiStore.addToast(templatesAdmin.error.value ?? 'Не удалось изменить статус шаблона', 'danger');
    }
  } finally {
    busy.value = false;
  }
}

const deleteTarget = ref<NotificationTemplateRow | null>(null);

async function onDeleteConfirm(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) return;
  busy.value = true;
  try {
    const deleted = await templatesAdmin.remove(target.id);
    if (deleted) {
      uiStore.addToast('Шаблон удалён', 'success');
    } else {
      uiStore.addToast(templatesAdmin.error.value ?? 'Не удалось удалить шаблон', 'danger');
    }
  } finally {
    busy.value = false;
    deleteTarget.value = null;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-semibold text-ink-1">Шаблоны уведомлений</h1>
        <p class="text-sm text-ink-3">
          Глобальные шаблоны (B-SA4′): текст и каналы доставки по событиям заказа.
          Деактивированный или удалённый шаблон пропускается при отправке (деградация).
        </p>
      </div>
      <AppButton label="Создать шаблон" data-testid="platform-template-create" @click="openCreate" />
    </header>

    <p
      v-if="templatesAdmin.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-templates-error"
    >
      {{ templatesAdmin.error.value }}
    </p>

    <AppSkeleton v-if="templatesAdmin.loading.value && templatesAdmin.templates.value.length === 0" :lines="3" />
    <AppTable v-else :columns="columns" :rows="rows" row-key="id" data-testid="platform-templates-table">
      <template #cell-slug="{ row }">
        <code class="text-sm text-ink-1">{{ row['slug'] }}</code>
      </template>
      <template #cell-status="{ row }">
        <AppBadge
          :label="STATUS_META[templateOf(row).isActive ? 'active' : 'inactive'].label"
          :tone="STATUS_META[templateOf(row).isActive ? 'active' : 'inactive'].tone"
        />
      </template>
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-2">
          <AppButton
            variant="secondary"
            size="sm"
            label="Изменить"
            :disabled="busy"
            :data-testid="`platform-template-edit-${row['id']}`"
            @click="openEdit(templateOf(row))"
          />
          <AppButton
            variant="secondary"
            size="sm"
            :label="templateOf(row).isActive ? 'Деактивировать' : 'Активировать'"
            :disabled="busy"
            :data-testid="`platform-template-toggle-${row['id']}`"
            @click="onToggleActive(templateOf(row))"
          />
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить"
            :disabled="busy"
            :data-testid="`platform-template-delete-${row['id']}`"
            @click="deleteTarget = templateOf(row)"
          />
        </div>
      </template>
    </AppTable>

    <!-- Создание / правка: поля паритетом с zod-схемой backend -->
    <AppModal :open="formOpen" :title="editing ? `Шаблон «${editing.slug}»` : 'Новый шаблон'" @close="closeForm">
      <form class="flex flex-col gap-4" data-testid="platform-template-form" @submit.prevent="onSubmit">
        <AppInput
          v-model="slugValue"
          label="Slug"
          required
          placeholder="Например: order_created"
          :error="formErrors.slug"
          test-id="platform-template-slug"
        />
        <AppInput
          v-model="titleValue"
          label="Заголовок"
          required
          placeholder="Например: Заказ №{{orderNumber}} принят"
          :error="formErrors.title"
          test-id="platform-template-title"
        />
        <label class="flex flex-col gap-1 text-sm">
          <span class="font-medium text-ink-2">Тело</span>
          <textarea
            v-model="bodyValue"
            rows="3"
            required
            data-testid="platform-template-body"
            class="rounded-lg border border-line bg-surface px-3 py-2 text-ink-1 outline-none focus:border-brand"
          />
          <span v-if="formErrors.body" class="text-xs text-danger">{{ formErrors.body }}</span>
        </label>
        <div class="flex flex-col gap-1 text-sm" data-testid="platform-template-channels">
          <span class="font-medium text-ink-2">Каналы</span>
          <div class="flex flex-wrap items-center gap-4">
            <label class="flex items-center gap-2 text-ink-2">
              <input v-model="channelPush" type="checkbox" data-testid="platform-template-channel-PUSH" />
              PUSH
            </label>
            <label class="flex items-center gap-2 text-ink-2">
              <input v-model="channelEmail" type="checkbox" data-testid="platform-template-channel-EMAIL" />
              EMAIL
            </label>
            <label class="flex items-center gap-2 text-ink-2">
              <input v-model="channelSms" type="checkbox" data-testid="platform-template-channel-SMS" />
              <span title="Легаси-канал: выключен, сообщения только логируются">SMS</span>
            </label>
          </div>
          <span v-if="formErrors.channels" class="text-xs text-danger">{{ formErrors.channels }}</span>
        </div>
        <div class="flex items-center justify-end gap-2">
          <AppButton variant="ghost" label="Отмена" @click="closeForm" />
          <AppButton type="submit" :label="editing ? 'Сохранить' : 'Создать'" :loading="saving" data-testid="platform-template-submit" />
        </div>
      </form>
    </AppModal>

    <ConfirmDelete
      :open="deleteTarget !== null"
      title="Удалить шаблон?"
      :description="
        deleteTarget
          ? `Шаблон «${deleteTarget.slug}» будет удалён; события с ним пропускаются при отправке (деградация).`
          : undefined
      "
      confirm-label="Удалить"
      :loading="busy"
      @cancel="deleteTarget = null"
      @confirm="onDeleteConfirm"
    />
  </div>
</template>