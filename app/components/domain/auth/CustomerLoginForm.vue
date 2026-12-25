<template>
  <div>
    <div class="mb-3 flex gap-2" role="tablist" aria-label="Способ входа">
      <button
        type="button"
        class="btn btn-sm flex-1"
        :class="mode === 'password' ? 'btn-primary' : 'btn-secondary'"
        data-testid="customer-login-mode-password"
        @click="mode = 'password'"
      >
        По паролю
      </button>
      <button
        type="button"
        class="btn btn-sm flex-1"
        :class="mode === 'otp' ? 'btn-primary' : 'btn-secondary'"
        data-testid="customer-login-mode-otp"
        @click="mode = 'otp'"
      >
        По коду
      </button>
    </div>
    <form v-if="mode === 'password'" class="flex flex-col gap-3" data-testid="customer-login-form" @submit.prevent="onSubmit">
    <AppInput
      v-model="identifier"
      label="Email или телефон"
      placeholder="ivan@example.com или +7 900 000-00-00"
      data-testid="customer-login-identifier"
      :error="errors.identifier"
    />
    <AppInput
      v-model="password"
      label="Пароль"
      type="password"
      data-testid="customer-login-password"
      :error="errors.password"
    />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="customer-login-submit">Войти</AppButton>
    <p v-if="mockMode" class="text-xs text-ink-3">
      Mock-режим: вход по зарегистрированному в этой вкладке клиенту.
    </p>
    </form>
    <OtpLoginForm v-else :redirect-on-success="redirectOnSuccess" />
  </div>
</template>

<script setup lang="ts">
/**
 * Вход клиента витрины: email или телефон + пароль (backend /auth/login).
 * Идентификатор определяется по «@»: с «@» — email, иначе телефон.
 */
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isPhone } from '../../../utils/validators';
import { safeRedirectTarget } from '../../../utils/auth-redirect';
import { isMockMode } from '../../../services/mock/mockMode';
import type { LoginRequest } from '../../../types/domains/auth';
import OtpLoginForm from './OtpLoginForm.vue';

const mockMode = isMockMode();

const props = withDefaults(
  defineProps<{
    /** Куда вести после успеха, если нет query.redirect. */
    redirectOnSuccess?: string;
  }>(),
  { redirectOnSuccess: '/client/menu' },
);

const auth = useAuth();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();

const identifier = ref('');
const password = ref('');
/** R1.2c: режим входа — пароль (дефолт) или OTP-код. */
const mode = ref<'password' | 'otp'>('password');
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const errors = reactive<{ identifier?: string; password?: string }>({});

async function onSubmit(): Promise<void> {
  const raw = identifier.value.trim();
  const isEmailLike = raw.includes('@');
  errors.identifier = isEmailLike ? (isEmail(raw) ? undefined : 'Некорректный email') : isPhone(raw) ? undefined : 'Телефон: 10–12 цифр';
  errors.password = password.value ? undefined : 'Укажите пароль';
  if (errors.identifier || errors.password) return;

  // Backend-контракт: ^\+?[0-9]{10,15}$ — убираем пробелы/дефисы/скобки, сохраняем «+».
  const loginPayload: LoginRequest = isEmailLike
    ? { email: raw, password: password.value, expectedRole: 'CUSTOMER' }
    : { phone: raw.replace(/[\s()-]/g, ''), password: password.value, expectedRole: 'CUSTOMER' };

  loading.value = true;
  formError.value = null;
  try {
    await auth.login(loginPayload);
    uiStore.addToast('Вы вошли в аккаунт', 'success');
    // S16: ?redirect= только внутренние пути (иначе — redirectOnSuccess).
    await router.push(safeRedirectTarget(route.query['redirect'], props.redirectOnSuccess));
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Не удалось войти. Проверьте данные.';
  } finally {
    loading.value = false;
  }
}
</script>