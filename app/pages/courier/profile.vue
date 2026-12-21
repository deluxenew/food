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
  if (!file) return;
  avatarError.value = null;
  try {
    await auth.uploadAvatar(file);
    uiStore.addToast('Аватар обновлён', 'success');
  } catch (cause) {
    avatarError.value = cause instanceof Error ? cause.message : 'Не удалось загрузить аватар';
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
        <div class="flex gap-2"><dt class="text-ink-3">Телефон:</dt><dd>{{ user.phone ?? '—' }}</dd></div>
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
        <label class="text-sm text-ink-2">
          <span class="mr-2">Аватар:</span>
          <input type="file" accept="image/*" class="text-xs" data-testid="courier-profile-avatar" @change="onAvatarChange" />
        </label>
      </div>
      <p v-if="avatarError" class="mt-2 text-sm text-danger">{{ avatarError }}</p>
    </AppCard>
  </div>
</template>
