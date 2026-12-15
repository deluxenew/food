<script setup lang="ts">
import { useAuthStore } from '../../stores/auth';
import { useTheme } from '../../composables/useTheme';

definePageMeta({ layout: 'client' });

const auth = useAuthStore();
const theme = useTheme();
const router = useRouter();

onMounted(() => {
  auth.hydrate();
});

async function onLogout(): Promise<void> {
  await auth.logout();
  await router.push('/client/menu');
}
</script>

<template>
  <div class="mx-auto max-w-xl">
    <h1 class="text-xl font-semibold text-ink-1">Профиль</h1>

    <div class="card mt-4 flex flex-col gap-3 p-4">
      <template v-if="auth.user">
        <p class="text-sm text-ink-1"><span class="text-ink-3">Email:</span> {{ auth.user.email }}</p>
        <p class="text-sm text-ink-1"><span class="text-ink-3">Имя:</span> {{ auth.user.name }}</p>
        <p class="text-sm text-ink-1"><span class="text-ink-3">Роль:</span> {{ auth.user.role }}</p>
        <button
          type="button"
          class="btn btn-danger btn-sm self-start"
          data-testid="profile-logout"
          @click="onLogout"
        >
          Выйти
        </button>
      </template>
      <template v-else>
        <p class="text-sm text-ink-2">
          Вы смотрите витрину как гость — заказы оформляются без регистрации.
        </p>
        <div class="flex flex-wrap gap-2">
          <NuxtLink to="/client/login" class="btn btn-primary btn-sm">Войти</NuxtLink>
          <NuxtLink to="/client/register" class="btn btn-secondary btn-sm">Регистрация</NuxtLink>
          <NuxtLink to="/admin/login" class="btn btn-ghost btn-sm">Войти как персонал</NuxtLink>
        </div>
      </template>

      <div class="border-t border-line pt-3">
        <p class="mb-2 text-sm text-ink-3">Тема интерфейса</p>
        <button type="button" class="btn btn-secondary btn-sm" aria-label="Переключить тему" @click="theme.toggle()">
          <!-- Подпись зависит от сохранённой темы (cookie) — только клиент, иначе hydration mismatch. -->
          <ClientOnly>
            <span>Переключить ({{ theme.mode.value === 'dark' ? 'тёмная' : 'светлая' }})</span>
            <template #fallback><span aria-hidden="true">Переключить</span></template>
          </ClientOnly>
        </button>
      </div>
    </div>
  </div>
</template>