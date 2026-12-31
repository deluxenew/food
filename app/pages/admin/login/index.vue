<script setup lang="ts">
import LoginForm from '../../../components/domain/auth/LoginForm.vue';
import { webHomeForBackendRole } from '../../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

// Общий вход персонала: дефолт — зона управления точкой /admin
// (ролевые экраны owner/manager/staff ведут точнее через свой expected-role).
const homePath = webHomeForBackendRole('MANAGER')!;
</script>

<template>
  <div class="w-full">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для персонала</h1>
    <p class="mb-4 text-sm text-ink-3">Панель тенанта: меню, заказы, кухня, доставка.</p>
    <LoginForm :redirect-on-success="homePath" />
    <nav class="mt-3 border-t border-line pt-3" aria-label="Вход для конкретной роли">
      <p class="mb-1 text-xs text-ink-3">Войдите через экран своей роли:</p>
      <ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <li><NuxtLink to="/admin/login/owner" class="text-brand" data-testid="role-link-owner">Владелец точки</NuxtLink></li>
        <li><NuxtLink to="/admin/login/manager" class="text-brand" data-testid="role-link-manager">Менеджер</NuxtLink></li>
        <li><NuxtLink to="/admin/login/staff" class="text-brand" data-testid="role-link-staff">Сотрудник</NuxtLink></li>
        <li><NuxtLink to="/courier/login" class="text-brand">Курьер</NuxtLink></li>
        <li><NuxtLink to="/platform/login" class="text-brand">Платформа</NuxtLink></li>
        <li><NuxtLink to="/client/login" class="text-brand">Покупатель</NuxtLink></li>
      </ul>
    </nav>
    <p class="mt-3 text-center text-xs text-ink-3">
      Нет аккаунта? <NuxtLink to="/admin/register" class="text-brand">Регистрация</NuxtLink>
    </p>
    <p class="mt-1 text-center text-xs text-ink-3">
      Вы — покупатель? <NuxtLink to="/client/login" class="text-brand">Войти в аккаунт</NuxtLink>
    </p>
  </div>
</template>