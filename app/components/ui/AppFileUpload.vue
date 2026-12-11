<template>
  <div class="flex flex-col gap-1 text-sm">
    <span v-if="label" class="font-medium text-ink-2">{{ label }}</span>
    <input
      ref="inputRef"
      type="file"
      :accept="accept"
      :multiple="multiple"
      class="hidden"
      @change="onChange"
    />
    <button type="button" class="btn btn-secondary w-fit" @click="inputRef?.click()">
      Выбрать файлы
    </button>
    <ul v-if="files.length" class="text-xs text-ink-3">
      <li v-for="file in files" :key="file.name">{{ file.name }} ({{ Math.round(file.size / 1024) }} КБ)</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
const inputRef = ref<HTMLInputElement | null>(null);

withDefaults(
  defineProps<{
    label?: string;
    accept?: string;
    multiple?: boolean;
  }>(),
  { multiple: false },
);

const emit = defineEmits<{
  files: [files: File[]];
}>();

const files = ref<File[]>([]);

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  files.value = Array.from(target.files ?? []);
  emit('files', files.value);
}
</script>