<script setup lang="ts">
/**
 * R1.3b: принятие инвайта сотрудника (?code=...) — имя и пароль (min 8).
 * После успеха — редирект на /admin/login (backend создал пользователя).
 */
import { ref } from 'vue';
import { staffApi } from '../../services/api/endpoints/staff';

definePageMeta({ layout: 'blank' });

const route = useRoute();
const router = useRouter();
const code = computed(() => String(route.query['code'] ?? ''));
const name = ref('');
const password = ref('');
const error = ref<string | null>(null);
const busy = ref(false);
const done = ref(false);

async function onSubmit(): Promise<void> {
  if (!code.value) {
    error.value = 'Некорректная ссылка приглашения';
    return;
  }
  if (name.value.trim().length < 1 || password.value.length < 8) {
    error.value = 'Укажите имя и пароль (минимум 8 символов)';
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    await staffApi.accept(code.value, name.value.trim(), password.value);
    done.value = true;
    await router.push('/admin/login');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось принять приглашение';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div>
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Принятие приглашения</h1>
    <p class="mb-4 text-sm text-ink-3">Укажите имя и пароль — аккаунт будет создан с ролью из приглашения.</p>
    <form v-if="!done" class="flex flex-col gap-3" data-testid="accept-invite-form" @submit.prevent="onSubmit">
      <AppInput v-model="name" label="Имя" test-id="accept-invite-name" />
      <AppInput v-model="password" label="Пароль" type="password" test-id="accept-invite-password" />
      <p v-if="error" class="text-sm text-danger" data-testid="accept-invite-error">{{ error }}</p>
      <AppButton type="submit" :loading="busy" data-testid="accept-invite-submit">Принять приглашение</AppButton>
    </form>
  </div>
</template>
