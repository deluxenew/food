<template>
  <!-- Мобильный оверлей: затемнение фона + выезжающий сайдбар. -->
  <div
    v-if="uiStore.mobileNavOpen"
    class="fixed inset-0 z-30 bg-black/40 md:hidden"
    aria-hidden="true"
    @click="uiStore.closeMobileNav()"
  />
  <aside
    class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 md:static md:h-full md:w-auto md:translate-x-0"
    :class="[uiStore.mobileNavOpen ? 'translate-x-0' : '-translate-x-full', uiStore.sidebarCollapsed ? 'md:w-14' : 'md:w-56']"
    data-testid="admin-sidebar"
  >
    <div class="flex items-center justify-between gap-2 px-3 py-4">
      <div class="flex items-center gap-2">
        <img src="/favicon.svg" alt="" class="h-7 w-7 rounded" />
        <span v-if="!uiStore.sidebarCollapsed || uiStore.mobileNavOpen" class="text-sm font-semibold text-ink-1" data-testid="admin-brand">
          Админка
        </span>
      </div>
      <button type="button" class="btn btn-ghost btn-sm md:hidden" aria-label="Закрыть меню" @click="uiStore.closeMobileNav()">
        ✕
      </button>
    </div>

    <nav class="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4 text-sm" @click="onNavClick">
      <NuxtLink
        v-for="group in navGroups"
        :key="group.title"
        :to="group.to"
        class="block rounded-lg px-3 py-2"
        :class="isActive(group.to) ? 'bg-brand-soft text-brand font-medium' : 'text-ink-2 hover:bg-surface-3'"
        :data-testid="`admin-nav-${group.key}`"
      >
        <span v-if="uiStore.sidebarCollapsed && !uiStore.mobileNavOpen" class="block text-center">{{ group.icon }}</span>
        <span v-else>{{ group.icon }} {{ group.title }}</span>
      </NuxtLink>
    </nav>

    <button type="button" class="btn btn-ghost btn-sm m-2 hidden md:inline-flex" @click="uiStore.toggleSidebar()">
      {{ uiStore.sidebarCollapsed ? '»' : '« Свернуть' }}
    </button>
  </aside>
</template>

<script setup lang="ts">
import { useUiStore } from '../../stores/ui';

const uiStore = useUiStore();
const route = useRoute();

interface NavItem {
  key: string;
  title: string;
  to: string;
  icon: string;
}

const navGroups: NavItem[] = [
  { key: 'dashboard', title: 'Дашборд', to: '/admin', icon: '📊' },
  { key: 'menu-categories', title: 'Категории', to: '/admin/menu/categories', icon: '🗂' },
  { key: 'menu-products', title: 'Товары', to: '/admin/menu/products', icon: '🌯' },
  { key: 'menu-modifiers', title: 'Модификаторы', to: '/admin/menu/modifiers', icon: '🧩' },
  { key: 'files', title: 'Файлы', to: '/admin/files', icon: '🖼' },
  { key: 'orders', title: 'Заказы', to: '/admin/orders', icon: '🧾' },
  { key: 'queue', title: 'Очередь кухни', to: '/admin/queue', icon: '🔥' },
  { key: 'delivery-couriers', title: 'Курьеры', to: '/admin/delivery/couriers', icon: '🚴' },
  { key: 'delivery-active', title: 'Активные доставки', to: '/admin/delivery/active', icon: '🗺' },
  { key: 'customers', title: 'Клиенты', to: '/admin/customers', icon: '👥' },
  { key: 'payments', title: 'Платежи', to: '/admin/payments', icon: '💳' },
  { key: 'ads-campaigns', title: 'Рекламные кампании', to: '/admin/ads/campaigns', icon: '📣' },
  { key: 'ads-analytics', title: 'Рекламная аналитика', to: '/admin/ads/analytics', icon: '📈' },
  { key: 'analytics', title: 'Аналитика', to: '/admin/analytics/dashboard', icon: '📉' },
  { key: 'settings', title: 'Настройки', to: '/admin/settings/general', icon: '⚙️' },
];

function isActive(to: string): boolean {
  return route.path === to || (to !== '/admin' && route.path.startsWith(to));
}

/** На мобильном закрываем оверлей после перехода по ссылке. */
function onNavClick(): void {
  uiStore.closeMobileNav();
}
</script>