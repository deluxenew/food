<template>
  <aside class="flex h-full w-56 flex-col border-r border-line bg-surface">
    <div class="flex items-center gap-2 px-3 py-4">
      <img src="/favicon.svg" alt="" class="h-7 w-7 rounded" />
      <span class="text-sm font-semibold text-ink-1" data-testid="platform-brand">Platform</span>
    </div>

    <nav class="flex-1 space-y-0.5 px-2 text-sm">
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
      <p>{{ auth.user?.email }}</p>
      <button type="button" class="btn btn-ghost btn-sm mt-1" @click="onLogout">Выйти</button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useAuth } from '../../composables/useAuth';

const auth = useAuth();
const route = useRoute();
const router = useRouter();

const navItems = [
  { key: 'tenants', title: 'Tenants', to: '/platform/tenants', icon: '🏪' },
  { key: 'billing', title: 'Billing', to: '/platform/billing/subscriptions', icon: '💳' },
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