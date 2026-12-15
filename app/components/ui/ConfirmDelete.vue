<template>
  <ClientOnly>
    <Teleport to="body">
      <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-black/40" @click="emit('cancel')" />
        <div class="card relative z-10 w-full max-w-sm p-5" role="alertdialog" aria-modal="true">
          <h3 class="text-base font-semibold text-ink-1">{{ title }}</h3>
          <p v-if="description" class="mt-2 text-sm text-ink-2">{{ description }}</p>
          <div class="mt-4 flex items-center justify-end gap-2">
            <AppButton variant="ghost" label="Отмена" data-testid="confirm-delete-cancel" @click="emit('cancel')" />
            <AppButton
              variant="danger"
              :label="confirmLabel"
              :loading="loading"
              :disabled="loading"
              data-testid="confirm-delete"
              @click="emit('confirm')"
            />
          </div>
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    description?: string;
    confirmLabel?: string;
    loading?: boolean;
  }>(),
  {
    title: 'Удалить?',
    confirmLabel: 'Удалить',
    loading: false,
  },
);

const emit = defineEmits<{
  confirm: [];
  cancel: [];
}>();
</script>