<script setup lang="ts">
import LoginForm from '../../components/domain/auth/LoginForm.vue';
import RoleLoginLinks from '../../components/domain/auth/RoleLoginLinks.vue';
import { webHomeForBackendRole } from '../../utils/role-home-contract';

definePageMeta({ layout: 'blank' });

// Единый контракт домов: курьер → /courier.
const homePath = webHomeForBackendRole('COURIER')!;
</script>

<template>
  <div data-testid="courier-login">
    <h1 class="mb-1 text-lg font-semibold text-ink-1">Вход курьера</h1>
    <p class="mb-4 text-sm text-ink-3">Лента доставок, статусы и заработок.</p>
    <LoginForm expected-role="COURIER" :redirect-on-success="homePath" />
    <RoleLoginLinks />
  </div>
</template>
