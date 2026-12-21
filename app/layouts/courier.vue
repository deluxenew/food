<template>
  <div class="flex min-h-screen flex-col bg-surface-2">
    <header class="border-b border-line bg-surface">
      <div class="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <NuxtLink to="/courier" class="text-base font-semibold text-ink-1">Курьер</NuxtLink>
        <span v-if="auth.user" class="truncate text-sm text-ink-3">{{ auth.user.name }}</span>
        <CourierNav class="ml-auto" />
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-testid="courier-logout"
          @click="onLogout"
        >
          Выйти
        </button>
      </div>
    </header>
    <main class="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
/** Кабинет курьера: навигация (задания/заработок/профиль), имя и выход. */
import { useAuthStore } from '../stores/auth';
import { useCourierStore } from '../stores/courier';

const auth = useAuthStore();
const courier = useCourierStore();
const router = useRouter();

async function onLogout(): Promise<void> {
  courier.reset();
  await auth.logout();
  await router.push('/courier/login');
}
</script>
