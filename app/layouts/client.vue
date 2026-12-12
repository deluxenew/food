<template>
  <TenantBrandingProvider>
    <div class="flex min-h-screen flex-col bg-surface-2 pb-14 sm:pb-0">
      <ClientHeader />
      <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <slot />
      </main>
      <ClientFooter />
      <ClientBottomNav />
    </div>
  </TenantBrandingProvider>
</template>

<script setup lang="ts">
import ClientHeader from '../components/layout/ClientHeader.vue';
import ClientFooter from '../components/layout/ClientFooter.vue';
import ClientBottomNav from '../components/layout/ClientBottomNav.vue';
import TenantBrandingProvider from '../components/domain/tenant/TenantBrandingProvider.vue';
</script>