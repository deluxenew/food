<script setup lang="ts">
import CustomerAuthForm from '../../components/domain/auth/CustomerAuthForm.vue';

definePageMeta({ layout: 'client' });
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-1 text-xl font-semibold text-ink-1">Вход</h1>
    <p class="mb-4 text-sm text-ink-3">
      Телефон — ваш аккаунт, пароль не нужен. Если номер уже зарегистрирован, вы войдёте;
      новый номер создаст аккаунт.
    </p>
    <CustomerAuthForm mode="login" />
    <p class="mt-3 text-center text-xs text-ink-3">
      Впервые здесь? <NuxtLink to="/client/register" class="text-brand">Зарегистрироваться</NuxtLink>
      · <NuxtLink to="/admin/login" class="text-brand">Вход для персонала</NuxtLink>
    </p>
  </div>
</template>