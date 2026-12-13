<script setup lang="ts">
/**
 * Установка нового пароля по токену из письма (backend /auth/password-reset).
 * Токен берётся из query (?token=…), страницы аутентификации не требуют.
 * После успеха backend гасит все сессии пользователя — редирект на вход.
 */
import { authApi } from '../../services/api/endpoints/auth';
import { useUiStore } from '../../stores/ui';
import { minLength } from '../../utils/validators';

const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();

const token = computed(() => {
  const raw = route.query['token'];
  return typeof raw === 'string' ? raw : '';
});
const password = ref('');
const confirm = ref('');
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const errors = reactive<{ password?: string; confirm?: string }>({});

async function onSubmit(): Promise<void> {
  errors.password = minLength(password.value, 8) ? undefined : 'Пароль минимум 8 символов';
  errors.confirm = confirm.value === password.value ? undefined : 'Пароли не совпадают';
  if (errors.password || errors.confirm) return;
  if (!token.value) {
    formError.value = 'Ссылка недействительна: отсутствует токен';
    return;
  }

  loading.value = true;
  formError.value = null;
  try {
    const result = await authApi.resetPassword(token.value, password.value);
    uiStore.addToast(result.message, 'success');
    await router.push('/client/login');
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Ссылка недействительна или истекла';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-1 text-xl font-semibold text-ink-1">Новый пароль</h1>
    <p class="mb-4 text-sm text-ink-3">
      Придумайте новый пароль — после сохранения потребуется вход с новым паролем
      (все прежние сессии завершаются).
    </p>

    <form class="flex flex-col gap-3" data-testid="reset-password-form" @submit.prevent="onSubmit">
      <AppInput
        v-model="password"
        label="Новый пароль"
        type="password"
        placeholder="минимум 8 символов"
        data-testid="reset-password-new"
        :error="errors.password"
      />
      <AppInput
        v-model="confirm"
        label="Повторите пароль"
        type="password"
        data-testid="reset-password-confirm"
        :error="errors.confirm"
      />
      <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
      <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="reset-password-submit">
        Сохранить пароль
      </AppButton>
    </form>

    <p class="mt-3 text-center text-xs text-ink-3">
      <NuxtLink to="/client/login" class="text-brand">Вернуться ко входу</NuxtLink>
    </p>
  </div>
</template>