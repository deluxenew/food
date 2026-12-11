<template>
  <div>
    <AppSkeleton v-if="loading && !tenant" :lines="4" />

    <div v-else-if="error && !tenant" class="flex flex-col items-center gap-3 p-8 text-center">
      <p class="text-sm text-danger">Тенант не найден{{ slug ? `: ${slug}` : '' }}</p>
      <NuxtLink to="/tenant-required" class="btn btn-secondary">Выбрать тенант</NuxtLink>
    </div>

    <slot v-else-if="tenant" :tenant="tenant" />
  </div>
</template>

<script setup lang="ts">
import { useTenant } from '../../../composables/useTenant';
import type { Tenant } from '../../../types/domains/tenant';

const { store, ensureLoaded } = useTenant();

const tenant = computed(() => store.current);
const loading = computed(() => store.loading);
const error = computed(() => store.error);
const slug = computed(() => store.slug);

onMounted(() => {
  void ensureLoaded();
});

defineSlots<{
  default(props: { tenant: Tenant }): unknown;
}>();
</script>