<template>
  <div class="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface p-6 text-center">
    <p class="text-6xl font-bold text-ink-3">{{ error?.statusCode ?? 500 }}</p>
    <h1 class="text-xl font-semibold text-ink-1">
      {{ error?.statusCode === 403 ? 'Доступ запрещён' : 'Что-то пошло не так' }}
    </h1>
    <p class="max-w-md text-sm text-ink-2">
      {{ error?.message ?? error?.statusMessage ?? 'Неизвестная ошибка' }}
    </p>
    <div class="flex gap-3">
      <NuxtLink to="/" class="btn btn-primary">На главную</NuxtLink>
      <button type="button" class="btn btn-secondary" @click="onRetry">Попробовать снова</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NuxtError } from '#app';

defineProps<{
  error: NuxtError;
}>();

function onRetry(): void {
  // clearError без redirect оставляет пользователя на несуществующем URL —
  // ведём на главную.
  void clearError({ redirect: '/' });
}
</script>