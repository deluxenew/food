<template>
  <ClientOnly>
    <Teleport to="body">
      <div v-if="open" class="fixed inset-0 z-50">
        <div class="absolute inset-0 bg-black/40" @click="emit('close')" />
        <div
          class="absolute top-0 h-full w-full max-w-sm bg-surface p-5 shadow-xl"
          :class="side === 'right' ? 'right-0' : 'left-0'"
          role="dialog"
          aria-modal="true"
        >
          <div class="mb-4 flex items-center justify-between gap-2">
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
withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    side?: 'left' | 'right';
  }>(),
  { side: 'right' },
);

const emit = defineEmits<{
  close: [];
}>();
</script>