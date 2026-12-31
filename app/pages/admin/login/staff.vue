<script setup lang="ts">
import LoginForm from '../../../components/domain/auth/LoginForm.vue';
import RoleLoginLinks from '../../../components/domain/auth/RoleLoginLinks.vue';
import { webHomeForBackendRole } from '../../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

// Единый контракт домов: STAFF после входа — в заказы точки (/admin/orders).
const homePath = webHomeForBackendRole('STAFF')!;
</script>

<template>
  <div class="w-full" data-testid="staff-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для сотрудника</h1>
    <p class="mb-4 text-sm text-ink-3">Рабочий экран персонала: заказы и очередь кухни.</p>
    <LoginForm expected-role="STAFF" :redirect-on-success="homePath" />
    <RoleLoginLinks />
  </div>
</template>
