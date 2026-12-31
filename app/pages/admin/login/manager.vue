<script setup lang="ts">
import LoginForm from '../../../components/domain/auth/LoginForm.vue';
import RoleLoginLinks from '../../../components/domain/auth/RoleLoginLinks.vue';
import { webHomeForBackendRole } from '../../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

// Единый контракт домов: менеджер → /admin.
const homePath = webHomeForBackendRole('MANAGER')!;
</script>

<template>
  <div class="w-full" data-testid="manager-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для менеджера</h1>
    <p class="mb-4 text-sm text-ink-3">Управление заказами, очередью кухни и доставкой точки.</p>
    <LoginForm expected-role="MANAGER" :redirect-on-success="homePath" />
    <RoleLoginLinks />
  </div>
</template>
