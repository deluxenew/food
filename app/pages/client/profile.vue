<script setup lang="ts">
/**
 * Профиль клиента (B5): просмотр + редактирование (backend PATCH /auth/me, B1/B3).
 * Просмотр: карточка (имя/email/телефон, роль-бейдж) + «Редактировать».
 * Редактирование: форма зеркалит zod-валидацию; у аккаунта С паролем при
 * изменении email/phone показывается «Текущий пароль» (гейт backend → 401).
 * Ошибки маппятся в форму (409 → inline под email/phone, 422 → по полям).
 * При монтировании — refreshUser: при сетевой ошибке мягкий тост, данные
 * из cookie-сессии показываются как есть.
 */
import { useAuthStore } from '../../stores/auth';
import { useUiStore } from '../../stores/ui';
import { useTheme } from '../../composables/useTheme';
import {
  mapProfileUpdateError,
  normalizePhoneInput,
  validateProfileForm,
  type ProfileFormErrors,
} from '../../utils/profile-validation';
import type { ProfileUpdateRequest } from '../../types/domains/auth';

definePageMeta({ layout: 'client' });

const auth = useAuthStore();
const uiStore = useUiStore();
const theme = useTheme();
const router = useRouter();

const editing = ref(false);
const saving = ref(false);
const formError = ref<string | null>(null);
const errors = ref<ProfileFormErrors>({});
const form = reactive({ name: '', email: '', phone: '', currentPassword: '' });

onMounted(async () => {
  auth.hydrate();
  try {
    await auth.refreshUser();
  } catch {
    // Сеть/401 — мягкий тост; показываем данные cookie-сессии (она цела).
    uiStore.addToast('Не удалось обновить профиль — показаны сохранённые данные', 'warning');
  }
});

const user = computed(() => auth.user);
const emailChanged = computed(() => form.email.trim() !== (user.value?.email ?? ''));
const phoneChanged = computed(() => normalizePhoneInput(form.phone) !== (user.value?.phone ?? ''));
/** Поле пароля: только аккаунт С паролем при изменении email/phone (гейт backend). */
const showPassword = computed(() => Boolean(user.value?.hasPassword) && (emailChanged.value || phoneChanged.value));

function clearErrors(): void {
  formError.value = null;
  errors.value = {};
}

/** «Редактировать»: форма заполняется текущим user, мутаций состояния нет. */
function startEdit(): void {
  const current = user.value;
  if (!current) return;
  form.name = current.name;
  form.email = current.email ?? '';
  form.phone = current.phone ?? '';
  form.currentPassword = '';
  clearErrors();
  editing.value = true;
}

/** Отмена: выход из режима без мутаций сессии/пользователя. */
function cancelEdit(): void {
  clearErrors();
  editing.value = false;
}

async function onSave(): Promise<void> {
  const current = user.value;
  if (!current || saving.value) return;

  clearErrors();
  const fieldErrors = validateProfileForm(form, {
    hasPassword: current.hasPassword,
    credentialsChanged: emailChanged.value || phoneChanged.value,
  });
  Object.assign(errors.value, fieldErrors);
  if (Object.keys(fieldErrors).length > 0) return;

  // Белый список backend: name всегда, email/phone — только изменённые
  // (пустое email/phone = «не менять»), currentPassword — только при гейте.
  const payload: ProfileUpdateRequest = { name: form.name.trim() };
  if (emailChanged.value) payload.email = form.email.trim();
  if (phoneChanged.value) payload.phone = normalizePhoneInput(form.phone);
  if (showPassword.value && form.currentPassword) payload.currentPassword = form.currentPassword;

  saving.value = true;
  try {
    await auth.updateProfile(payload);
    uiStore.addToast('Профиль обновлён', 'success');
    editing.value = false;
  } catch (error) {
    const mapped = mapProfileUpdateError(error);
    Object.assign(errors.value, mapped.fieldErrors);
    formError.value = mapped.formError;
  } finally {
    saving.value = false;
  }
}

async function onLogout(): Promise<void> {
  await auth.logout();
  await router.push('/client/menu');
}
</script>

<template>
  <div class="mx-auto max-w-xl">
    <h1 class="text-xl font-semibold text-ink-1">Профиль</h1>

    <div class="card mt-4 flex flex-col gap-3 p-4">
      <template v-if="auth.user">
        <!-- Просмотр -->
        <template v-if="!editing">
          <p class="text-sm text-ink-1">
            <span class="text-ink-3">Имя:</span>
            <span data-testid="profile-view-name">{{ auth.user.name }}</span>
          </p>
          <p class="text-sm text-ink-1">
            <span class="text-ink-3">Email:</span>
            <span data-testid="profile-view-email">{{ auth.user.email }}</span>
          </p>
          <p class="text-sm text-ink-1">
            <span class="text-ink-3">Телефон:</span>
            <span data-testid="profile-view-phone">{{ auth.user.phone ?? 'не указан' }}</span>
          </p>
          <p class="flex items-center gap-2 text-sm">
            <span class="text-ink-3">Роль:</span>
            <AppBadge :label="auth.user.role" :tone="auth.user.role === 'client' ? 'neutral' : 'info'" />
          </p>
          <button
            type="button"
            class="btn btn-secondary btn-sm self-start"
            data-testid="profile-edit"
            @click="startEdit"
          >
            Редактировать
          </button>
        </template>

        <!-- Редактирование -->
        <form v-else class="flex flex-col gap-3" data-testid="profile-form" @submit.prevent="onSave">
          <AppInput
            v-model="form.name"
            label="Имя"
            data-testid="profile-name"
            :error="errors.name"
            :invalid="Boolean(errors.name)"
          />
          <AppInput
            v-model="form.email"
            label="Email"
            type="email"
            data-testid="profile-email"
            :error="errors.email"
            :invalid="Boolean(errors.email)"
          />
          <AppInput
            v-model="form.phone"
            label="Телефон"
            type="tel"
            placeholder="+7 900 000-00-00"
            data-testid="profile-phone"
            :error="errors.phone"
            :invalid="Boolean(errors.phone)"
          />
          <!-- Гейт backend: аккаунт С паролем при смене email/phone. -->
          <AppInput
            v-if="showPassword"
            v-model="form.currentPassword"
            label="Текущий пароль"
            type="password"
            data-testid="profile-current-password"
            :error="errors.currentPassword"
            :invalid="Boolean(errors.currentPassword)"
          />
          <p v-if="formError" class="text-sm text-danger" data-testid="profile-form-error">{{ formError }}</p>
          <div class="flex gap-2">
            <AppButton type="submit" :loading="saving" data-testid="profile-save">Сохранить</AppButton>
            <AppButton type="button" variant="ghost" data-testid="profile-cancel" @click="cancelEdit">
              Отмена
            </AppButton>
          </div>
        </form>

        <button
          type="button"
          class="btn btn-danger btn-sm self-start"
          data-testid="profile-logout"
          @click="onLogout"
        >
          Выйти
        </button>
      </template>
      <template v-else>
        <p class="text-sm text-ink-2">
          Вы смотрите витрину как гость — заказы оформляются без регистрации.
        </p>
        <div class="flex flex-wrap gap-2">
          <NuxtLink to="/client/login" class="btn btn-primary btn-sm">Войти</NuxtLink>
          <NuxtLink to="/client/register" class="btn btn-secondary btn-sm">Регистрация</NuxtLink>
          <NuxtLink to="/admin/login" class="btn btn-ghost btn-sm">Войти как персонал</NuxtLink>
        </div>
      </template>

      <div class="border-t border-line pt-3">
        <p class="mb-2 text-sm text-ink-3">Тема интерфейса</p>
        <button type="button" class="btn btn-secondary btn-sm" aria-label="Переключить тему" @click="theme.toggle()">
          <!-- Подпись зависит от сохранённой темы (cookie) — только клиент, иначе hydration mismatch. -->
          <ClientOnly>
            <span>Переключить ({{ theme.mode.value === 'dark' ? 'тёмная' : 'светлая' }})</span>
            <template #fallback><span aria-hidden="true">Переключить</span></template>
          </ClientOnly>
        </button>
      </div>
    </div>
  </div>
</template>
