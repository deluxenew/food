<template>
  <div>
    <div class="flex gap-1 border-b border-line" role="tablist">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        role="tab"
        class="px-3 py-2 text-sm font-medium"
        :class="model === tab.value ? 'border-b-2 border-brand text-brand' : 'text-ink-3'"
        @click="model = tab.value"
      >
        {{ tab.label }}
      </button>
    </div>
    <div class="pt-3">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
export interface TabItem {
  value: string;
  label: string;
}

const model = defineModel<string>({ required: true });

defineProps<{
  tabs: TabItem[];
}>();
</script>