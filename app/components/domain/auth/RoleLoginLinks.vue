<template>
  <nav class="mt-3 border-t border-line pt-3" aria-label="Вход по роли">
    <p class="mb-1 text-xs text-ink-3">Вход для своей роли:</p>
    <ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs">
      <li v-for="link in links" :key="link.to">
        <NuxtLink
          :to="link.to"
          class="text-brand hover:underline"
          :class="link.to === currentPath ? 'font-semibold' : ''"
          :aria-current="link.to === currentPath ? 'page' : undefined"
        >
          {{ link.label }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
/** Навигация по 6 ролевым экранам входа — чтобы каждый был доступен с других экранов. */
const links = [
  { to: '/platform/login', label: 'Платформа' },
  { to: '/admin/login/owner', label: 'Владелец точки' },
  { to: '/admin/login/manager', label: 'Менеджер' },
  { to: '/admin/login/staff', label: 'Сотрудник' },
  { to: '/courier/login', label: 'Курьер' },
  { to: '/client/login', label: 'Покупатель' },
] as const;

const currentPath = useRoute().path;
</script>
