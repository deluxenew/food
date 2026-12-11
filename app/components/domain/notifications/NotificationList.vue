<template>
  <ul class="flex flex-col gap-1">
    <li v-if="items.length === 0" class="py-4 text-center text-xs text-ink-3">Уведомлений нет</li>
    <li
      v-for="notification in items"
      :key="notification.id"
      class="rounded-lg border p-2"
      :class="notification.read ? 'border-line opacity-60' : 'border-brand-soft bg-brand-soft/40'"
    >
      <button type="button" class="w-full text-left" @click="emit('read', notification.id)">
        <p class="text-xs font-medium text-ink-1">{{ notification.title }}</p>
        <p class="text-xs text-ink-2">{{ notification.body }}</p>
        <p class="mt-0.5 text-[10px] text-ink-3">{{ fromNow(notification.createdAt) }}</p>
      </button>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { fromNow } from '../../../utils/dates';
import type { AppNotification } from '../../../types/domains/notifications';

defineProps<{
  items: AppNotification[];
}>();

const emit = defineEmits<{
  read: [id: string];
}>();
</script>