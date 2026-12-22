<template>
  <form class="flex flex-col gap-3" data-testid="customer-register-form" @submit.prevent="onSubmit">
    <AppInput
      v-model="name"
      label="Имя"
      placeholder="Иван"
      data-testid="customer-register-name"
      :error="errors.name"
    />
    <AppInput
      v-model="email"
      label="Email"
      type="email"
      placeholder="ivan@example.com"
      data-testid="customer-register-email"
      :error="errors.email"
    />
    <AppInput
      v-model="phone"
      label="Телефон"
      type="tel"
      placeholder="+7 900 000-00-00"
      data-testid="customer-register-phone"
      :error="errors.phone"
    />
    <AppInput
      v-model="password"
      label="Пароль"
      type="password"
      placeholder="минимум 8 символов"
      data-testid="customer-register-password"
      :error="errors.password"
    />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading" :disabled="!hydrated" data-testid="customer-register-submit">
      Зарегистрироваться
    </AppButton>
    <p v-if="mockMode" class="text-xs text-ink-3">
      Mock-режим: аккаунт клиента хранится в sessionStorage текущей вкладки.
    </p>
  </form>
</template>

<script setup lang="ts">
/**
 * Регистрация клиента витрины паролем (backend /auth/customer-register):
 * email + телефон образуют связку аккаунта, пароль задаётся сразу.
 * После успеха — сессия клиента и редирект в меню.
 */
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { useTenantStore } from '../../../stores/tenant';
import { isEmail, isPhone, isRequired, minLength } from '../../../utils/validators';
import { safeRedirectTarget } from '../../../utils/auth-redirect';
import { isMockMode } from '../../../services/mock/mockMode';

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
const tenantStore = useTenantStore();
const route = useRoute();
const router = useRouter();

const name = ref('');
const email = ref('');
const phone = ref('');
const password = ref('');
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const errors = reactive<{ name?: string; email?: string; phone?: string; password?: string }>({});

async function onSubmit(): Promise<void> {
  errors.name = isRequired(name.value) ? undefined : 'Укажите имя';
  errors.email = isEmail(email.value) ? undefined : 'Некорректный email';
  errors.phone = isPhone(phone.value) ? undefined : 'Телефон: 10–12 цифр, например +7 900 000-00-00';
  errors.password = minLength(password.value, 8) ? undefined : 'Пароль минимум 8 символов';
  if (errors.name || errors.email || errors.phone || errors.password) return;

  const slug = tenantStore.slug;
  if (!slug) {
    formError.value = 'Тенант витрины не определён — обновите страницу';
    return;
  }

  // Backend-контракт: ^\+?[0-9]{10,15}$ — убираем пробелы/дефисы/скобки, сохраняем «+».
  const normalizedPhone = phone.value.trim().replace(/[\s()-]/g, '');

  loading.value = true;
  formError.value = null;
  try {
    await auth.registerCustomer(
      { name: name.value.trim(), email: email.value.trim(), phone: normalizedPhone, password: password.value },
      slug,
    );
    uiStore.addToast('Регистрация выполнена', 'success');
    // S16: ?redirect= только внутренние пути (иначе — redirectOnSuccess).
    await router.push(safeRedirectTarget(route.query['redirect'], props.redirectOnSuccess));
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Не удалось зарегистрироваться';
  } finally {
    loading.value = false;
  }
}
</script>