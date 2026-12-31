<script setup lang="ts">
import LoginForm from '../../../components/domain/auth/LoginForm.vue';
import RoleLoginLinks from '../../../components/domain/auth/RoleLoginLinks.vue';
import { webHomeForBackendRole } from '../../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

// Единый контракт домов: владелец → /admin (витрина + настройки точки).
const homePath = webHomeForBackendRole('TENANT_OWNER')!;
</script>

<template>
  <div class="w-full" data-testid="owner-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для владельца точки</h1>
    <p class="mb-4 text-sm text-ink-3">Панель владельца: меню, заказы, настройки и аналитика.</p>
    <LoginForm expected-role="TENANT_OWNER" :redirect-on-success="homePath" />
    <p class="mt-3 text-center text-xs text-ink-3">
      Нет аккаунта? <NuxtLink to="/admin/register" class="text-brand">Регистрация</NuxtLink>
    </p>
    <RoleLoginLinks />
  </div>
</template>
