<template>
  <form class="flex flex-col gap-3" data-testid="login-form" @submit.prevent="onSubmit">
    <AppInput
      v-model="email"
      label="Email"
      type="email"
      placeholder="you@example.local"
      data-testid="login-email"
      :error="errors.email"
    />
    <AppInput
      v-model="password"
      label="Пароль"
      type="password"
      placeholder="••••••••"
      data-testid="login-password"
      :error="errors.password"
    />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading" data-testid="login-submit">Войти</AppButton>
    <p class="text-xs text-ink-3">
      Mock-режим: любой непустой пароль; email с префиксом <code>admin@</code> даёт роль платформенного админа.
    </p>
  </form>
</template>

<script setup lang="ts">
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isRequired, minLength } from '../../../utils/validators';

const props = withDefaults(
  defineProps<{
    /** Куда редиректить после входа, если нет query.redirect. */
    redirectOnSuccess?: string;
  }>(),
  {},
);

const auth = useAuth();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();

const email = ref('');
const password = ref('');
const loading = ref(false);
const formError = ref<string | null>(null);
const errors = reactive<{ email?: string; password?: string }>({});

async function onSubmit(): Promise<void> {
  errors.email = isRequired(email.value) && isEmail(email.value) ? undefined : 'Укажите корректный email';
  errors.password = minLength(password.value, 4) ? undefined : 'Минимум 4 символа';
  if (errors.email || errors.password) return;

  loading.value = true;
  formError.value = null;
  try {
    await auth.login({ email: email.value, password: password.value });
    uiStore.addToast('Вы вошли в систему', 'success');
    const redirect = route.query['redirect'];
    const target = typeof redirect === 'string' ? redirect : (props.redirectOnSuccess ?? '/');
    await router.push(target);
  } catch {
    formError.value = 'Не удалось войти. Проверьте данные.';
  } finally {
    loading.value = false;
  }
}
</script>