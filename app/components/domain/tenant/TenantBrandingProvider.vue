<template>
  <slot />
</template>

<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';

/**
 * Применяет branding тенанта к CSS-переменным (--tenant-primary/--tenant-accent)
 * и тёмной теме. Работает только на клиенте.
 */
const tenantStore = useTenantStore();

watch(
  () => tenantStore.current?.branding,
  (branding) => {
    if (import.meta.server || !branding) return;
    const root = document.documentElement;
    root.style.setProperty('--tenant-primary', branding.primaryColor);
    root.style.setProperty('--tenant-accent', branding.accentColor);
    root.classList.toggle('dark', branding.themeMode === 'dark');
  },
  { immediate: true },
);
</script>