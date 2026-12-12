<script setup lang="ts">
import CustomerRegisterForm from '../../components/domain/auth/CustomerRegisterForm.vue';

definePageMeta({ layout: 'client' });
</script>

<template>
  <div class="mx-auto max-w-md">
    <h1 class="mb-1 text-xl font-semibold text-ink-1">Регистрация</h1>
    <p class="mb-4 text-sm text-ink-3">
      Аккаунт покупателя: email и телефон — связка для входа и восстановления
      пароля. Заказы доступны и без регистрации — как гость.
    </p>
    <CustomerRegisterForm />
    <p class="mt-3 text-center text-xs text-ink-3">
      Уже зарегистрированы? <NuxtLink to="/client/login" class="text-brand">Войти</NuxtLink>
    </p>
  </div>
</template>