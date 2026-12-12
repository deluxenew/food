<template>
  <ClientOnly>
    <div class="fixed inset-x-4 bottom-20 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-72">
      <div
        v-for="toast in uiStore.toasts"
        :key="toast.id"
        class="rounded-lg px-4 py-3 text-sm text-white shadow-lg"
        :class="toastClass(toast.type)"
        role="status"
      >
        {{ toast.message }}
      </div>
    </div>
  </ClientOnly>
</template>

<script setup lang="ts">
import { useUiStore, type ToastType } from '../../stores/ui';

const uiStore = useUiStore();

function toastClass(type: ToastType): string {
  const map: Record<ToastType, string> = {
    info: 'bg-info',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-danger',
  };
  return map[type];
}

// Автоскрытие тостов через 4 секунды.
watch(
  () => uiStore.toasts.map((toast) => toast.id),
  (ids, previousIds) => {
    for (const id of ids) {
      if (previousIds?.includes(id)) continue;
      setTimeout(() => uiStore.removeToast(id), 4000);
    }
  },
  { immediate: true },
);
</script>