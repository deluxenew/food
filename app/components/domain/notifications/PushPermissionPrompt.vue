<template>
  <div class="rounded-card border border-dashed border-line p-3 text-xs text-ink-3">
    <p v-if="permission === 'granted'">Уведомления включены ✅</p>
    <p v-else-if="permission === 'denied'">Уведомления запрещены в настройках браузера</p>
    <p v-else-if="permission === 'unsupported'">Push не поддерживается этим браузером</p>
    <template v-else>
      <p class="mb-2">Включить push-уведомления о статусе заказа?</p>
      <AppButton size="sm" variant="secondary" data-testid="push-permission" @click="onRequest">
        Включить уведомления
      </AppButton>
    </template>
    <p class="mt-2">Placeholder: реальная доставка push появится вместе с backend (VAPID).</p>
  </div>
</template>

<script setup lang="ts">
import { requestPushPermission } from '../../../composables/useNotifications';

type PermissionState = NotificationPermission | 'unsupported';

const permission = ref<PermissionState | null>(null);

onMounted(() => {
  if (import.meta.server || !('Notification' in window)) {
    permission.value = 'unsupported';
  } else {
    permission.value = Notification.permission;
  }
});

async function onRequest(): Promise<void> {
  permission.value = await requestPushPermission();
}
</script>