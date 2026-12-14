<script setup lang="ts">
/**
 * N6: /platform — хаб платформенной зоны (раньше страницы не было → 404).
 * Ролевой редирект — тот же контракт, что у хаба «/» и
 * resolveStaffLoginTarget (utils/auth-redirect):
 * - platform_admin → /platform/tenants;
 * - персонал тенанта → /admin (чужая зона);
 * - клиент → витрина «/»;
 * - гость → auth.global отправит на /platform/login с redirect.
 */
import { useAuthStore } from '../../stores/auth';
import { PLATFORM_HOME, ADMIN_HOME } from '../../utils/auth-redirect';

definePageMeta({
  middleware: [
    async () => {
      const auth = useAuthStore();
      auth.hydrate();
      if (auth.role === 'platform_admin') {
        return navigateTo(PLATFORM_HOME, { replace: true });
      }
      if (auth.role === 'tenant_owner' || auth.role === 'tenant_manager') {
        return navigateTo(ADMIN_HOME, { replace: true });
      }
      if (auth.isAuthenticated) {
        return navigateTo('/', { replace: true });
      }
      // Гость: редиректит auth.global (login зоны открыты).
    },
  ],
});
</script>

<template>
  <div aria-hidden="true" />
</template>