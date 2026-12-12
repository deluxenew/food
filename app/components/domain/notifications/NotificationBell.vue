<template>
  <div v-if="showBell" class="relative">
    <button
      type="button"
      class="btn btn-ghost btn-sm relative"
      aria-label="Уведомления"
      data-testid="notification-bell"
      @click="open = !open"
    >
      🔔
      <span
        v-if="unreadCount > 0"
        class="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white"
        data-testid="notification-count"
      >
        {{ unreadCount }}
      </span>
    </button>

    <AppDrawer :open="open" title="Уведомления" @close="open = false">
      <NotificationList :items="items" @read="onRead" />
      <PushPermissionPrompt class="mt-3" />
    </AppDrawer>
  </div>
</template>

<script setup lang="ts">
import { useNotifications } from '../../../composables/useNotifications';
import { useAuthStore } from '../../../stores/auth';
import { useTenantStore } from '../../../stores/tenant';

const notifications = useNotifications();
const authStore = useAuthStore();
const tenantStore = useTenantStore();

const open = ref(false);
const items = computed(() => notifications.items.value);
const unreadCount = computed(() => notifications.unreadCount.value);
/** Бэкенд отдаёт уведомления только персоналу тенанта (staff-only listLog) — клиенту/гостю колокол не нужен. */
const showBell = computed(() => authStore.isTenantStaff);

onMounted(() => {
  authStore.hydrate();
  if (showBell.value) {
    void notifications.load(tenantStore.slug);
  }
});

async function onRead(id: string): Promise<void> {
  await notifications.markRead(id);
}
</script>