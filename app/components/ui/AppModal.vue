<template>
  <ClientOnly>
    <Teleport to="body">
      <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div class="absolute inset-0 bg-black/40" @click="emit('close')" />
        <div class="card relative z-10 w-full max-w-lg p-5" role="dialog" aria-modal="true">
          <div class="mb-3 flex items-center justify-between gap-2">
            <h3 class="text-base font-semibold text-ink-1">{{ title }}</h3>
            <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">✕</button>
          </div>
          <slot />
        </div>
      </div>
    </Teleport>
  </ClientOnly>
</template>

<script setup lang="ts">
defineProps<{
  open: boolean;
  title?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();
</script>