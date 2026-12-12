<script setup lang="ts">
import CustomerLoginForm from '../../components/domain/auth/CustomerLoginForm.vue';

definePageMeta({ layout: 'client' });
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-1 text-xl font-semibold text-ink-1">Вход</h1>
    <p class="mb-4 text-sm text-ink-3">
      Войдите по email или телефону и паролю аккаунта.
    </p>
    <CustomerLoginForm />
    <p class="mt-3 text-center text-xs text-ink-3">
      Забыли пароль? <NuxtLink to="/client/forgot-password" class="text-brand">Восстановить</NuxtLink>
    </p>
    <p class="mt-2 text-center text-xs text-ink-3">
      Впервые здесь? <NuxtLink to="/client/register" class="text-brand">Зарегистрироваться</NuxtLink>
      · <NuxtLink to="/admin/login" class="text-brand">Вход для персонала</NuxtLink>
    </p>
  </div>
</template>