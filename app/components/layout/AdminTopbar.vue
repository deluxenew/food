<template>
  <div class="glass sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line px-4 py-3">
    <div class="flex min-w-0 items-center gap-3">
      <button
        type="button"
        class="btn btn-ghost btn-sm shrink-0 md:hidden"
        aria-label="Открыть меню"
        data-testid="admin-mobile-nav-toggle"
        @click="uiStore.toggleMobileNav()"
      >
        ☰
      </button>
      <TenantStatusBadge v-if="tenant" :status="tenant.status" class="shrink-0" />
      <span class="truncate text-sm font-medium text-ink-1" data-testid="current-tenant">
        {{ tenant?.name ?? '—' }}
      </span>
    </div>

    <div class="flex shrink-0 items-center gap-2">
      <span class="hidden text-xs text-ink-3 sm:block">{{ user?.email }}</span>
      <AppButton variant="ghost" size="sm" data-testid="admin-logout" @click="onLogout">Выйти</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAuth } from '../../composables/useAuth';
import { useTenantStore } from '../../stores/tenant';
import { useUiStore } from '../../stores/ui';

const auth = useAuth();
const tenantStore = useTenantStore();
const uiStore = useUiStore();
const router = useRouter();
const user = auth.user;

const tenant = computed(() => tenantStore.current);

async function onLogout(): Promise<void> {
  await auth.logout();
  await router.push('/admin/login');
}
</script>