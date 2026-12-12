<template>
  <nav
    class="glass fixed inset-x-0 bottom-0 z-30 border-t border-line sm:hidden"
    aria-label="Основная навигация"
  >
    <div class="mx-auto flex max-w-6xl items-stretch justify-around px-2 py-1">
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors"
        :class="isActive(item.to) ? 'text-brand' : 'text-ink-3 hover:text-ink-1'"
        :data-testid="`bottom-nav-${item.key}`"
      >
        <span class="text-lg leading-none" aria-hidden="true">{{ item.icon }}</span>
        <span class="truncate">{{ item.label }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
const route = useRoute();

const navItems = [
  { key: 'menu', label: 'Меню', to: '/client/menu', icon: '🌯' },
  { key: 'orders', label: 'Заказы', to: '/client/orders', icon: '🧾' },
  { key: 'profile', label: 'Профиль', to: '/client/profile', icon: '👤' },
];

function isActive(to: string): boolean {
  return route.path === to || route.path.startsWith(`${to}/`);
}
</script>