<template>
  <footer class="mt-10 border-t border-line bg-surface">
    <div class="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-ink-3 sm:flex-row sm:items-center sm:justify-between">
      <p>{{ tenant?.name ?? appName }} — шаурма и напитки</p>
      <p v-if="supportEmail">Поддержка: <a :href="`mailto:${supportEmail}`" class="text-brand">{{ supportEmail }}</a></p>
    </div>
  </footer>
</template>

<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';

const tenantStore = useTenantStore();
const config = useRuntimeConfig();

const tenant = computed(() => tenantStore.current);
const appName = config.public.appName;
const supportEmail = computed(() => tenant.value?.supportEmail ?? config.public.supportEmail);
</script>