<template>
  <!-- display:contents — не создаёт бокса, layout не ломается. -->
  <div class="contents" :style="brandVars">
    <slot />
  </div>
</template>

<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';

/**
 * Применяет branding тенанта к CSS-переменным (--tenant-primary/--tenant-accent).
 * P2-4: значения биндятся в SSR-разметку (инлайн-style на обёртке) — брендовые
 * цвета видны с первой отрисовки, без вспышки дефолтной темы. Клиентский watch
 * на documentElement оставлен: после гидрации переменные глобальны (в т.ч. для
 * вне layout, например тостов). Тёмная тема НЕ переключается здесь:
 * выбор пользователя (useTheme, cookie sp_theme) приоритетнее themeMode тенанта.
 */
const tenantStore = useTenantStore();

const brandVars = computed(() => {
  const branding = tenantStore.current?.branding;
  if (!branding) return undefined;
  return {
    '--tenant-primary': branding.primaryColor,
    '--tenant-accent': branding.accentColor,
  };
});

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
