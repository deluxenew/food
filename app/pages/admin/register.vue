<script setup lang="ts">
import RegisterForm from '../../components/domain/auth/RegisterForm.vue';

definePageMeta({ layout: 'blank' });
</script>

<template>
  <div class="w-full">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Регистрация тенанта</h1>
    <p class="mb-4 text-sm text-ink-3">Создайте аккаунт владельца точки общепита.</p>
    <RegisterForm />
    <p class="mt-3 text-center text-xs text-ink-3">
      Уже есть аккаунт? <NuxtLink to="/admin/login" class="text-brand">Войти</NuxtLink>
    </p>
  </div>
</template>