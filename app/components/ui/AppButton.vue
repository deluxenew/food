<template>
  <button
    :type="type"
    :disabled="disabled || loading"
    class="btn"
    :class="[variantClass, sizeClass]"
  >
    <span
      v-if="loading"
      aria-hidden="true"
      class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
    />
    <slot>{{ label }}</slot>
  </button>
</template>

<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    label?: string;
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md';
    type?: 'button' | 'submit';
    loading?: boolean;
    disabled?: boolean;
  }>(),
  {
    variant: 'primary',
    size: 'md',
    type: 'button',
    loading: false,
    disabled: false,
  },
);

const variantClass = computed(() => {
  const map: Record<'primary' | 'secondary' | 'ghost' | 'danger', string> = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    ghost: 'btn-ghost',
    danger: 'btn-danger',
  };
  return map[props.variant];
});

const sizeClass = computed(() => (props.size === 'sm' ? 'btn-sm' : ''));
</script>