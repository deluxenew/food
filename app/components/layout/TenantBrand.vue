<template>
  <div class="flex items-center gap-2">
    <img
      v-if="tenant?.branding.logoUrl"
      :src="tenant.branding.logoUrl"
      :alt="tenant.name"
      class="h-8 w-8 rounded-lg object-cover"
    />
    <img v-else src="/favicon.svg" alt="" class="h-8 w-8 rounded-lg" />
    <div class="min-w-0 leading-tight">
      <p class="truncate text-sm font-semibold text-ink-1" data-testid="tenant-name">{{ tenant?.name ?? appName }}</p>
      <p v-if="tenant?.pickupAddress" class="hidden truncate text-xs text-ink-3 sm:block">{{ tenant.pickupAddress }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';

const tenantStore = useTenantStore();
const config = useRuntimeConfig();

const tenant = computed(() => tenantStore.current);
const appName = config.public.appName;
</script>