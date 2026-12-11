<template>
  <div class="flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
    <div class="flex items-center gap-3">
      <TenantStatusBadge v-if="tenant" :status="tenant.status" />
      <span class="text-sm font-medium text-ink-1" data-testid="current-tenant">
        {{ tenant?.name ?? '—' }}
      </span>
    </div>

    <div class="flex items-center gap-2">
      <span class="hidden text-xs text-ink-3 sm:block">{{ auth.user?.email }}</span>
      <AppButton variant="ghost" size="sm" data-testid="admin-logout" @click="onLogout">Выйти</AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useAuth } from '../../composables/useAuth';
import { useTenantStore } from '../../stores/tenant';

const auth = useAuth();
const tenantStore = useTenantStore();
const router = useRouter();

const tenant = computed(() => tenantStore.current);

async function onLogout(): Promise<void> {
  await auth.logout();
  await router.push('/admin/login');
}
</script>