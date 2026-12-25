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
    <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="login-submit">Войти</AppButton>
    <p v-if="mockMode" class="text-xs text-ink-3">
      Mock-режим: любой пароль от 8 символов; <code>admin@</code> — платформенный админ,
      <code>manager@</code> — персонал точки, <code>courier@</code> — курьер.
    </p>
  </form>
</template>

<script setup lang="ts">
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isRequired, minLength } from '../../../utils/validators';
import { resolveStaffLoginTarget, safeRedirectTarget } from '../../../utils/auth-redirect';
import { isMockMode } from '../../../services/mock/mockMode';
import type { ExpectedLoginRole } from '../../../types/domains/auth';

const mockMode = isMockMode();

const props = withDefaults(
  defineProps<{
    /** Куда редиректить после входа, если нет query.redirect. */
    redirectOnSuccess?: string;
    /** Роль экрана входа (backend expectedRole); без неё — легаси-вход. */
    expectedRole?: ExpectedLoginRole;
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
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const errors = reactive<{ email?: string; password?: string }>({});

async function onSubmit(): Promise<void> {
  errors.email = isRequired(email.value) && isEmail(email.value) ? undefined : 'Укажите корректный email';
  // S16: паритет с политикой создания паролей (backend register/reset/change — min 8).
  errors.password = minLength(password.value, 8) ? undefined : 'Пароль минимум 8 символов';
  if (errors.email || errors.password) return;

  loading.value = true;
  formError.value = null;
  try {
    await auth.login({
      email: email.value,
      password: password.value,
      ...(props.expectedRole ? { expectedRole: props.expectedRole } : {}),
    });
    uiStore.addToast('Вы вошли в систему', 'success');
    // S16: ?redirect= только внутренние пути (иначе — redirectOnSuccess).
    const rawTarget = safeRedirectTarget(route.query['redirect'], props.redirectOnSuccess ?? '/');
    // P3-1: цель редиректа корректируется под роль — platform_admin не
    // попадает в tenant-зону (403), персонал тенанта — в platform-зону.
    const target = resolveStaffLoginTarget(auth.role.value, rawTarget);
    await router.push(target);
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Не удалось войти. Проверьте данные.';
  } finally {
    loading.value = false;
  }
}
</script>