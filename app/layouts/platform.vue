<template>
  <div class="flex h-screen overflow-hidden bg-surface-2">
    <PlatformSidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <!-- Мобильный топбар: на десктопе сайдбар статичен, кнопка скрыта. -->
      <div class="glass sticky top-0 z-20 flex items-center gap-2 border-b border-line px-4 py-3 md:hidden">
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          aria-label="Открыть меню"
          data-testid="platform-mobile-nav-toggle"
          @click="uiStore.toggleMobileNav()"
        >
          ☰
        </button>
        <span class="text-sm font-semibold text-ink-1">Platform</span>
      </div>
      <main class="animate-fade-in flex-1 overflow-y-auto p-4 lg:p-6">
        <slot />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import PlatformSidebar from '../components/layout/PlatformSidebar.vue';
import { useUiStore } from '../stores/ui';

const uiStore = useUiStore();
</script>