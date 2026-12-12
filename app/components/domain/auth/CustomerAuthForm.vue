<template>
  <form class="flex flex-col gap-3" data-testid="customer-auth-form" @submit.prevent="onSubmit">
    <AppInput
      v-model="name"
      label="Имя"
      placeholder="Иван"
      data-testid="customer-auth-name"
      :error="errors.name"
    />
    <AppInput
      v-model="phone"
      label="Телефон"
      type="tel"
      placeholder="+7 900 000-00-00"
      data-testid="customer-auth-phone"
      :error="errors.phone"
    />
    <AppInput
      v-if="mode === 'register'"
      v-model="email"
      label="Email (опционально)"
      type="email"
      data-testid="customer-auth-email"
      :error="errors.email"
    />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading" data-testid="customer-auth-submit">
      {{ mode === 'login' ? 'Войти' : 'Зарегистрироваться' }}
    </AppButton>
    <p v-if="mockMode" class="text-xs text-ink-3">
      Mock-режим: вход по телефону без пароля; привязка к текущему тенанту витрины.
    </p>
  </form>
</template>

<script setup lang="ts">
/**
 * Форма входа/регистрации клиента витрины (backend /auth/customer-entry).
 * Телефон — идентификатор: новый номер создаёт аккаунт, существующий — вход.
 * Паролей у клиентов нет (OTP — TODO backend), поэтому вход и регистрация
 * — одна операция, страницы различаются только подачей.
 */
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { useTenantStore } from '../../../stores/tenant';
import { isEmail, isPhone, isRequired } from '../../../utils/validators';
import { isMockMode } from '../../../services/mock/mockMode';

const mockMode = isMockMode();

const props = withDefaults(
  defineProps<{
    /** login | register — влияет на заголовок кнопки и поле email. */
    mode?: 'login' | 'register';
    /** Куда вести после успеха, если нет query.redirect. */
    redirectOnSuccess?: string;
  }>(),
  { mode: 'login' },
);

const auth = useAuth();
const uiStore = useUiStore();
const tenantStore = useTenantStore();
const route = useRoute();
const router = useRouter();

const name = ref('');
const phone = ref('');
const email = ref('');
const loading = ref(false);
const formError = ref<string | null>(null);
const errors = reactive<{ name?: string; phone?: string; email?: string }>({});

async function onSubmit(): Promise<void> {
  errors.name = isRequired(name.value) ? undefined : 'Укажите имя';
  errors.phone = isPhone(phone.value) ? undefined : 'Телефон: 10–12 цифр, например +7 900 000-00-00';
  errors.email = !email.value.trim() || isEmail(email.value) ? undefined : 'Некорректный email';
  if (errors.name || errors.phone || errors.email) return;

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
      { name: name.value.trim(), phone: normalizedPhone, email: email.value.trim() || undefined },
      slug,
    );
    uiStore.addToast(
      props.mode === 'login' ? 'Вы вошли в аккаунт' : 'Регистрация выполнена',
      'success',
    );
    const redirect = route.query['redirect'];
    await router.push(typeof redirect === 'string' ? redirect : (props.redirectOnSuccess ?? '/client/menu'));
  } catch (error) {
    formError.value =
      error instanceof Error && error.message ? error.message : 'Не удалось войти. Проверьте данные.';
  } finally {
    loading.value = false;
  }
}
</script>