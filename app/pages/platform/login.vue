<script setup lang="ts">
import LoginForm from '../../components/domain/auth/LoginForm.vue';
import RoleLoginLinks from '../../components/domain/auth/RoleLoginLinks.vue';
import { isMockMode } from '../../services/mock/mockMode';
import { webHomeForBackendRole } from '../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

const mockMode = isMockMode();
// Единый контракт домов: платформа → /platform/tenants.
const homePath = webHomeForBackendRole('SUPER_ADMIN')!;
</script>

<template>
  <div class="w-full" data-testid="platform-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход для платформы</h1>
    <p class="mb-4 text-sm text-ink-3">SaaS-панель: тенанты, биллинг, аудит.</p>
    <LoginForm expected-role="SUPER_ADMIN" :redirect-on-success="homePath" />
    <p v-if="mockMode" class="mt-3 text-xs text-ink-3">
      Mock-режим: email с префиксом <code>admin@</code> даёт роль платформенного админа.
    </p>
    <RoleLoginLinks />
  </div>
</template>