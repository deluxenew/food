<template>
  <form class="flex flex-col gap-3" @submit.prevent="onSubmit">
    <AppInput v-model="name" label="Имя" data-testid="register-name" :error="errors.name" />
    <AppInput v-model="email" label="Email" type="email" :error="errors.email" />
    <AppInput v-model="password" label="Пароль" type="password" :error="errors.password" />
    <AppInput v-model="tenantSlug" label="Slug тенанта (опционально)" placeholder="demo-shaurma" />
    <p v-if="formError" class="text-sm text-danger">{{ formError }}</p>
    <AppButton type="submit" :loading="loading">Зарегистрироваться</AppButton>
  </form>
</template>

<script setup lang="ts">
import { useAuth } from '../../../composables/useAuth';
import { useUiStore } from '../../../stores/ui';
import { isEmail, isRequired, minLength } from '../../../utils/validators';

const auth = useAuth();
const uiStore = useUiStore();
const router = useRouter();

const name = ref('');
const email = ref('');
const password = ref('');
const tenantSlug = ref('');
const loading = ref(false);
const formError = ref<string | null>(null);
const errors = reactive<{ name?: string; email?: string; password?: string }>({});

async function onSubmit(): Promise<void> {
  errors.name = isRequired(name.value) ? undefined : 'Укажите имя';
  errors.email = isEmail(email.value) ? undefined : 'Укажите корректный email';
  errors.password = minLength(password.value, 6) ? undefined : 'Минимум 6 символов';
  if (errors.name || errors.email || errors.password) return;

  loading.value = true;
  formError.value = null;
  try {
    await auth.register({
      name: name.value,
      email: email.value,
      password: password.value,
      tenantSlug: tenantSlug.value || undefined,
    });
    uiStore.addToast('Регистрация выполнена (mock)', 'success');
    await router.push('/admin');
  } catch {
    formError.value = 'Не удалось зарегистрироваться.';
  } finally {
    loading.value = false;
  }
}
</script>