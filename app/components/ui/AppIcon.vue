<template>
  <Icon
    :icon="resolvedName"
    :width="size"
    :height="size"
    :aria-hidden="ariaLabel ? false : undefined"
    :aria-label="ariaLabel"
  />
</template>

<script setup lang="ts">
/**
 * Иконка меню на Iconify с офлайн-subset (A4).
 *
 * Невалидное или неизвестное имя → DEFAULT_ICON (см. app/utils/icons.ts).
 * Subset зарегистрирован плагином app/plugins/icons.ts, поэтому внешних
 * запросов к api.iconify.design нет.
 *
 * Без ariaLabel иконка декоративная (aria-hidden); с ariaLabel — озвучивается
 * скринридером (aria-hidden снимается).
 */
import { Icon } from '@iconify/vue';
import { computed } from 'vue';
import { resolveIconName } from '../../utils/icons';

const props = withDefaults(
  defineProps<{
    name?: string | null;
    size?: number;
    ariaLabel?: string;
  }>(),
  { size: 24 },
);

const resolvedName = computed(() => resolveIconName(props.name));
</script>