<script setup lang="ts">
/**
 * Кабинет курьера: профиль (backend PATCH /auth/me и POST /auth/avatar).
 * Редактируется только имя — смена email/phone требует гейт пароля и вынесена
 * в общую страницу профиля; здесь она не нужна для работы курьера.
 */
import { useAuthStore } from '../../stores/auth';
import { useUiStore } from '../../stores/ui';
import { initials } from '../../utils/formatters';

definePageMeta({ layout: 'courier', middleware: ['rbac'], rbac: ['courier'] });

const auth = useAuthStore();
const uiStore = useUiStore();
const user = computed(() => auth.user);

const editing = ref(false);
const saving = ref(false);
const name = ref('');
const error = ref<string | null>(null);
const avatarError = ref<string | null>(null);
const avatarUploading = ref(false);

function startEdit(): void {
  name.value = user.value?.name ?? '';
  error.value = null;
  editing.value = true;
}

async function save(): Promise<void> {
  const trimmed = name.value.trim();
  if (!trimmed) {
    error.value = 'Укажите имя';
    return;
  }
  if (saving.value) return;
  saving.value = true;
  error.value = null;
  try {
    await auth.updateProfile({ name: trimmed });
    uiStore.addToast('Профиль обновлён', 'success');
    editing.value = false;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить профиль';
  } finally {
    saving.value = false;
  }
}

async function onAvatarChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file || avatarUploading.value) return;
  avatarError.value = null;
  avatarUploading.value = true;
  try {
    await auth.uploadAvatar(file);
    uiStore.addToast('Аватар обновлён', 'success');
  } catch (cause) {
    avatarError.value = cause instanceof Error ? cause.message : 'Не удалось загрузить аватар';
  } finally {
    avatarUploading.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="text-xl font-semibold text-ink-1">Профиль курьера</h1>

    <AppCard v-if="user" class="mt-4" title="Личные данные" data-testid="courier-profile">
      <div class="flex items-center gap-3">
        <div
          class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-sm font-semibold text-brand"
          aria-hidden="true"
        >
          <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" class="h-full w-full object-cover" />
          <span v-else>{{ initials(user.name) }}</span>
        </div>
        <div class="min-w-0">
          <p class="truncate text-base font-semibold text-ink-1">{{ user.name }}</p>
          <p class="truncate text-sm text-ink-3">{{ user.email }}</p>
        </div>
      </div>

      <dl class="mt-4 flex flex-col gap-1 text-sm text-ink-2">
        <!-- В users.phone у курьера может быть null: контактный телефон живёт
             в карточке couriers (tenant-справочник); до /courier/profile (K1)
             показываем честный плейсхолдер, а не прочерки, похожие на сбой. -->
        <div class="flex gap-2">
          <dt class="text-ink-3">Телефон аккаунта:</dt>
          <dd>{{ user.phone ?? 'не указан' }}</dd>
        </div>
        <div class="flex gap-2"><dt class="text-ink-3">Точка:</dt><dd>{{ user.tenantSlug ?? '—' }}</dd></div>
      </dl>

      <div class="mt-4 flex flex-wrap items-center gap-2">
        <button
          v-if="!editing"
          type="button"
          class="btn btn-secondary btn-sm"
          data-testid="courier-profile-edit"
          @click="startEdit"
        >
          Изменить имя
        </button>
        <template v-else>
          <AppInput v-model="name" label="Имя" test-id="courier-profile-name" :error="error ?? undefined" />
          <AppButton :loading="saving" data-testid="courier-profile-save" @click="save">Сохранить</AppButton>
          <button type="button" class="btn btn-ghost btn-sm" @click="editing = false">Отмена</button>
        </template>
        <!-- Стилизованный загрузчик в том же паттерне, что и клиентский профиль:
             нативный input скрыт, видна кнопка. -->
        <label class="btn btn-secondary btn-sm w-fit cursor-pointer">
          {{ avatarUploading ? 'Загрузка…' : 'Аватар: выбрать файл' }}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="hidden"
            data-testid="courier-profile-avatar"
            :disabled="avatarUploading"
            @change="onAvatarChange"
          />
        </label>
      </div>
      <p v-if="avatarUploading" class="mt-2 text-xs text-ink-3">Загружаем изображение…</p>
      <p v-if="avatarError" class="mt-2 text-sm text-danger">{{ avatarError }}</p>
    </AppCard>
  </div>
</template>
