<script setup lang="ts">
/**
 * Профиль клиента (B5): просмотр + редактирование (backend PATCH /auth/me, B1/B3).
 * Просмотр: карточка (аватар/инициалы, имя/email/телефон, роль-бейдж) + «Редактировать».
 * O1: аватар — загрузка файла в режиме редактирования (backend POST /auth/avatar),
 * без avatarUrl — круг с инициалами; ошибки маппятся строкой под полем.
 * Редактирование: форма зеркалит zod-валидацию; у аккаунта С паролем при
 * изменении email/phone показывается «Текущий пароль» (гейт backend → 401).
 * Ошибки маппятся в форму (409 → inline под email/phone, 422 → по полям).
 * При монтировании — refreshUser: при сетевой ошибке мягкий тост, данные
 * из cookie-сессии показываются как есть.
 */
import { useAuthStore } from '../../stores/auth';
import { useUiStore } from '../../stores/ui';
import { useTheme } from '../../composables/useTheme';
import RoleLoginLinks from '../../components/domain/auth/RoleLoginLinks.vue';
import { initials } from '../../utils/formatters';
import {
  mapAvatarUploadError,
  mapProfileUpdateError,
  normalizePhoneInput,
  validateProfileForm,
  type ProfileFormErrors,
} from '../../utils/profile-validation';
import { mapPasswordError, validatePasswordForm, type PasswordFormValues, type PasswordFormErrors } from '../../utils/password-validation';
import type { ProfileUpdateRequest } from '../../types/domains/auth';
import TelegramLinkBlock from '../../components/domain/auth/TelegramLinkBlock.vue';
import FavoritesBlock from '../../components/domain/auth/FavoritesBlock.vue';
import AddressesBlock from '../../components/domain/auth/AddressesBlock.vue';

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
/** O1: загрузка аватара (своё состояние — не часть формы profile). */
const avatarUploading = ref(false);
const avatarError = ref<string | null>(null);
/** O2: «Безопасность» — смена/установка пароля (не зависит от editing). */
const passwordForm = reactive<PasswordFormValues>({ currentPassword: '', newPassword: '' });
const passwordSaving = ref(false);
const passwordError = ref<string | null>(null);
const passwordFieldErrors = ref<PasswordFormErrors>({});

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
  avatarError.value = null;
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

/**
 * O1: загрузка аватара (backend POST /auth/avatar) — немедленная семантика:
 * backend пишет файл и возвращает user с avatarUrl, сессия обновляется.
 * Ошибки маппятся строкой под полем (415 формат, 413 размер, 422 нет файла).
 */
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
  } catch (error) {
    avatarError.value = mapAvatarUploadError(error);
  } finally {
    avatarUploading.value = false;
  }
}

function clearPasswordErrors(): void {
  passwordError.value = null;
  passwordFieldErrors.value = {};
}

/**
 * O2: единая форма «Безопасность» — у парольного аккаунта смена (currentPassword
 * + newPassword), у гостя установка (newPassword). Валидация min 8 зеркалит
 * backend; ошибки 401/422 маппятся в поля/общий блок. После успеха store сам
 * вызывает refreshUser (сессия/hasPassword обновляются).
 */
async function onSubmitPassword(): Promise<void> {
  const current = auth.user;
  if (!current || passwordSaving.value) return;
  clearPasswordErrors();
  const fieldErrors = validatePasswordForm(passwordForm, { hasPassword: current.hasPassword });
  Object.assign(passwordFieldErrors.value, fieldErrors);
  if (Object.keys(fieldErrors).length > 0) return;

  passwordSaving.value = true;
  try {
    if (current.hasPassword) {
      await auth.changePassword(passwordForm.currentPassword, passwordForm.newPassword);
      uiStore.addToast('Пароль изменён', 'success');
    } else {
      await auth.setPassword(passwordForm.newPassword);
      uiStore.addToast('Пароль установлен', 'success');
    }
    passwordForm.currentPassword = '';
    passwordForm.newPassword = '';
  } catch (error) {
    const mapped = mapPasswordError(error);
    Object.assign(passwordFieldErrors.value, mapped.fieldErrors);
    passwordError.value = mapped.formError;
  } finally {
    passwordSaving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-xl">
    <h1 class="text-xl font-semibold text-ink-1">Профиль</h1>

    <div class="card mt-4 flex flex-col gap-3 p-4">
      <template v-if="auth.user">
        <!-- Просмотр -->
        <template v-if="!editing">
          <!-- O1: аватар — img при avatarUrl; фоллбэк — круг с инициалами -->
          <div class="flex items-center gap-3">
            <img
              v-if="auth.user.avatarUrl"
              :src="auth.user.avatarUrl"
              alt="Аватар пользователя"
              class="h-14 w-14 shrink-0 rounded-full border border-line object-cover"
              data-testid="profile-avatar"
            />
            <span
              v-else
              class="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line bg-surface-3 text-base font-semibold text-ink-2"
              data-testid="profile-avatar-fallback"
              aria-hidden="true"
            >
              {{ initials(auth.user.name) }}
            </span>
            <p class="min-w-0 truncate text-xs text-ink-3">Аватар профиля</p>
          </div>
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
          <!-- O1: аватар — загрузка немедленная (backend POST /auth/avatar) -->
          <div class="flex items-center gap-3">
            <img
              v-if="auth.user.avatarUrl"
              :src="auth.user.avatarUrl"
              alt="Аватар пользователя"
              class="h-14 w-14 shrink-0 rounded-full border border-line object-cover"
              data-testid="profile-avatar-edit-preview"
            />
            <span
              v-else
              class="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line bg-surface-3 text-base font-semibold text-ink-2"
              aria-hidden="true"
            >
              {{ initials(auth.user.name) }}
            </span>
            <label class="btn btn-secondary btn-sm w-fit cursor-pointer">
              {{ avatarUploading ? 'Загрузка…' : 'Загрузить фото' }}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                class="hidden"
                data-testid="profile-avatar-input"
                :disabled="avatarUploading"
                @change="onAvatarChange"
              />
            </label>
          </div>
          <p v-if="avatarError" class="text-sm text-danger" data-testid="profile-avatar-error">{{ avatarError }}</p>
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
        <RoleLoginLinks />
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

    <!-- O2: безопасность — смена пароля / установка пароля гостем. -->
    <div v-if="auth.user" class="card mt-4 p-4" data-testid="profile-security">
      <h2 class="mb-3 text-base font-semibold text-ink-1">Безопасность</h2>
      <form class="flex flex-col gap-3" data-testid="password-form" @submit.prevent="onSubmitPassword">
        <p class="text-xs text-ink-3">
          {{
            auth.user.hasPassword
              ? 'Смените пароль: текущий и новый (минимум 8 символов).'
              : 'У аккаунта нет пароля — установите его (минимум 8 символов).'
          }}
        </p>
        <AppInput
          v-if="auth.user.hasPassword"
          v-model="passwordForm.currentPassword"
          label="Текущий пароль"
          type="password"
          autocomplete="current-password"
          test-id="password-current"
          :error="passwordFieldErrors.currentPassword"
          :invalid="Boolean(passwordFieldErrors.currentPassword)"
        />
        <AppInput
          v-model="passwordForm.newPassword"
          label="Новый пароль"
          type="password"
          autocomplete="new-password"
          test-id="password-new"
          :error="passwordFieldErrors.newPassword"
          :invalid="Boolean(passwordFieldErrors.newPassword)"
        />
        <p v-if="passwordError" class="text-sm text-danger" data-testid="password-error">{{ passwordError }}</p>
        <AppButton type="submit" :loading="passwordSaving" data-testid="password-submit">
          {{ auth.user.hasPassword ? 'Сменить пароль' : 'Установить пароль' }}
        </AppButton>
      </form>
    </div>

    <!-- R1.4c: избранное и адресная книга клиента. -->
    <div v-if="auth.user" class="card mt-4 flex flex-col gap-3 p-4">
      <section data-testid="profile-favorites">
        <h2 class="mb-2 text-base font-semibold text-ink-1">Избранное</h2>
        <FavoritesBlock />
      </section>
      <section class="border-t border-line pt-3" data-testid="profile-addresses">
        <h2 class="mb-2 text-base font-semibold text-ink-1">Адреса доставки</h2>
        <AddressesBlock />
      </section>
    </div>

    <!-- R1.2c: привязка Telegram (уведомления о заказах). -->
    <div v-if="auth.user" class="card mt-4 p-4" data-testid="profile-telegram">
      <h2 class="mb-3 text-base font-semibold text-ink-1">Telegram</h2>
      <TelegramLinkBlock />
    </div>
  </div>
</template>
