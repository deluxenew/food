<template>
  <form class="flex flex-col gap-3" @submit.prevent="onSubmit">
    <AppInput v-model="name" label="Имя" data-testid="register-name" :error="errors.name" />
    <AppInput v-model="email" label="Email" type="email" :error="errors.email" />
    <AppInput v-model="password" label="Пароль" type="password" :error="errors.password" />
    <AppInput v-model="tenantSlug" label="Slug тенанта (опционально)" placeholder="demo-shaurma" :error="errors.tenantSlug" />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading" :disabled="!hydrated">Зарегистрироваться</AppButton>
  </form>
</template>

<script setup lang="ts">
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isRequired, minLength } from '../../../utils/validators';

const auth = useAuth();
const uiStore = useUiStore();
const router = useRouter();

/** Слаг backend: латиница, цифры, дефис, 3–48 символов. */
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;

const name = ref('');
const email = ref('');
const password = ref('');
const tenantSlug = ref('');
const loading = ref(false);
/** До гидрации кнопка disabled — нативная отправка формы заблокирована. */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});
const formError = ref<string | null>(null);
const errors = reactive<{ name?: string; email?: string; password?: string; tenantSlug?: string }>({});

async function onSubmit(): Promise<void> {
  errors.name = isRequired(name.value) ? undefined : 'Укажите имя';
  errors.email = isEmail(email.value) ? undefined : 'Укажите корректный email';
  // Backend-требование: пароль минимум 8 символов.
  errors.password = minLength(password.value, 8) ? undefined : 'Минимум 8 символов';
  if (tenantSlug.value && !SLUG_PATTERN.test(tenantSlug.value)) {
    errors.tenantSlug = 'Слаг: латиница, цифры, дефис (3–48 символов)';
  } else {
    errors.tenantSlug = undefined;
  }
  if (errors.name || errors.email || errors.password || errors.tenantSlug) return;

  loading.value = true;
  formError.value = null;
  try {
    const session = await auth.register({
      name: name.value,
      email: email.value,
      password: password.value,
      tenantSlug: tenantSlug.value || undefined,
    });
    uiStore.addToast('Регистрация выполнена', 'success');
    // Real-режим: новый тенант создаётся с указанным slug — ведём в его админку.
    const slug = session.user.tenantSlug;
    await router.push(slug ? `/admin?tenant=${slug}` : '/admin');
  } catch (error) {
    formError.value = error instanceof Error ? error.message : 'Не удалось зарегистрироваться.';
  } finally {
    loading.value = false;
  }
}
</script>