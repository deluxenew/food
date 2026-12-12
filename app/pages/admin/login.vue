<script setup lang="ts">
import LoginForm from '../../components/domain/auth/LoginForm.vue';

definePageMeta({ layout: 'blank' });
</script>

<template>
  <div class="w-full">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для персонала</h1>
    <p class="mb-4 text-sm text-ink-3">Панель тенанта: меню, заказы, кухня, доставка.</p>
    <LoginForm redirect-on-success="/admin" />
    <p class="mt-3 text-center text-xs text-ink-3">
      Нет аккаунта? <NuxtLink to="/admin/register" class="text-brand">Регистрация</NuxtLink>
    </p>
    <p class="mt-1 text-center text-xs text-ink-3">
      Вы — покупатель? <NuxtLink to="/client/login" class="text-brand">Войти в аккаунт</NuxtLink>
    </p>
  </div>
</template>