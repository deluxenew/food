<template>
  <slot />
</template>

<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';

/**
 * Применяет branding тенанта к CSS-переменным (--tenant-primary/--tenant-accent).
 * Работает только на клиенте. Тёмная тема НЕ переключается здесь:
 * выбор пользователя (useTheme, cookie sp_theme) приоритетнее themeMode тенанта.
 */
const tenantStore = useTenantStore();

watch(
  () => tenantStore.current?.branding,
  (branding) => {
    if (import.meta.server || !branding) return;
    const root = document.documentElement;
    root.style.setProperty('--tenant-primary', branding.primaryColor);
    root.style.setProperty('--tenant-accent', branding.accentColor);
  },
  { immediate: true },
);
</script>