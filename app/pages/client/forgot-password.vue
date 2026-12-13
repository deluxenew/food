<script setup lang="ts">
/**
 * Восстановление пароля: запрос ссылки сброса по email или телефону.
 * В mock-режиме токен возвращается сразу и показывается прямо здесь
 * (реальной почты нет), в real — письмо на почту аккаунта (MailHog в dev).
 */
import { authApi } from '../../services/api/endpoints/auth';
import { useUiStore } from '../../stores/ui';
import { isEmail, isPhone } from '../../utils/validators';

const uiStore = useUiStore();

const identifier = ref('');
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const successMessage = ref<string | null>(null);
/** Токен сброса — только mock-режим (для e2e/демо без реальной почты). */
const mockToken = ref<string | null>(null);

async function onSubmit(): Promise<void> {
  const raw = identifier.value.trim();
  const valid = raw.includes('@') ? isEmail(raw) : isPhone(raw);
  if (!valid) {
    formError.value = 'Укажите email или телефон аккаунта';
    return;
  }

  loading.value = true;
  formError.value = null;
  successMessage.value = null;
  mockToken.value = null;
  try {
    const result = await authApi.requestPasswordReset(raw);
    successMessage.value = result.message;
    if (result.token) mockToken.value = result.token;
    uiStore.addToast('Ссылка для сброса отправлена', 'success');
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Не удалось отправить ссылку';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-1 text-xl font-semibold text-ink-1">Забыли пароль?</h1>
    <p class="mb-4 text-sm text-ink-3">
      Укажите email или телефон аккаунта — отправим ссылку для установки нового пароля.
      Ссылка действует 60 минут и может быть использована один раз.
    </p>

    <form class="flex flex-col gap-3" data-testid="forgot-password-form" @submit.prevent="onSubmit">
      <AppInput
        v-model="identifier"
        label="Email или телефон"
        placeholder="ivan@example.com или +7 900 000-00-00"
        data-testid="forgot-password-identifier"
      />
      <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
      <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="forgot-password-submit">
        Отправить ссылку
      </AppButton>
    </form>

    <div v-if="successMessage" class="card mt-4 flex flex-col gap-2 p-4" data-testid="forgot-password-success">
      <p class="text-sm text-ink-1">{{ successMessage }}</p>
      <NuxtLink v-if="mockToken" :to="`/client/reset-password?token=${mockToken}`" class="text-sm text-brand" data-testid="forgot-password-token-link">
        Mock: открыть ссылку сброса
      </NuxtLink>
    </div>

    <p class="mt-3 text-center text-xs text-ink-3">
      <NuxtLink to="/client/login" class="text-brand">Вернуться ко входу</NuxtLink>
    </p>
  </div>
</template>