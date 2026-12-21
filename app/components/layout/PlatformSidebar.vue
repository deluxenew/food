<template>
  <!-- Мобильный оверлей: затемнение фона + выезжающий сайдбар. -->
  <div
    v-if="uiStore.mobileNavOpen"
    class="fixed inset-0 z-30 bg-black/40 md:hidden"
    aria-hidden="true"
    @click="uiStore.closeMobileNav()"
  />
  <aside
    class="fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line bg-surface transition-transform duration-200 md:static md:h-full md:w-56 md:translate-x-0"
    :class="uiStore.mobileNavOpen ? 'translate-x-0' : '-translate-x-full'"
    data-testid="platform-sidebar"
  >
    <div class="flex items-center justify-between gap-2 px-3 py-4">
      <div class="flex items-center gap-2">
        <img src="/favicon.svg" alt="" class="h-7 w-7 rounded" />
        <span class="text-sm font-semibold text-ink-1" data-testid="platform-brand">Platform</span>
      </div>
      <button type="button" class="btn btn-ghost btn-sm md:hidden" aria-label="Закрыть меню" @click="uiStore.closeMobileNav()">
        ✕
      </button>
    </div>

    <nav class="flex-1 space-y-0.5 px-2 text-sm" @click="uiStore.closeMobileNav()">
      <NuxtLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="block rounded-lg px-3 py-2"
        :class="isActive(item.to) ? 'bg-brand-soft text-brand font-medium' : 'text-ink-2 hover:bg-surface-3'"
        :data-testid="`platform-nav-${item.key}`"
      >
        {{ item.icon }} {{ item.title }}
      </NuxtLink>
    </nav>

    <div class="border-t border-line p-3 text-xs text-ink-3">
      <p class="truncate">{{ user?.email }}</p>
      <button type="button" class="btn btn-ghost btn-sm mt-1" @click="onLogout">Выйти</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useAuth } from '../../composables/useAuth';
import { useUiStore } from '../../stores/ui';

const auth = useAuth();
const uiStore = useUiStore();
const route = useRoute();
const router = useRouter();
const user = auth.user;

const navItems = [
  { key: 'tenants', title: 'Tenants', to: '/platform/tenants', icon: '🏪' },
  { key: 'users', title: 'Users', to: '/platform/users', icon: '👥' },
  { key: 'billing', title: 'Billing', to: '/platform/billing/subscriptions', icon: '💳' },
  { key: 'settings', title: 'Settings', to: '/platform/settings', icon: '⚙️' },
  { key: 'templates', title: 'Templates', to: '/platform/templates', icon: '📧' },
  { key: 'ads', title: 'Ads', to: '/platform/ads/global-campaigns', icon: '📣' },
  { key: 'analytics', title: 'Analytics', to: '/platform/analytics/platform-dashboard', icon: '📈' },
  { key: 'audit', title: 'Audit', to: '/platform/audit/logs', icon: '📜' },
];

function isActive(to: string): boolean {
  return route.path === to || route.path.startsWith(to);
}

async function onLogout(): Promise<void> {
  await auth.logout();
  await router.push('/platform/login');
}
</script>