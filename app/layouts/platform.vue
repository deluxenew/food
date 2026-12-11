<template>
  <div class="flex h-screen overflow-hidden bg-surface-2">
    <PlatformSidebar />
    <main class="flex-1 overflow-y-auto p-4 lg:p-6">
      <slot />
    </main>
  </div>
</template>

<script setup lang="ts">
import PlatformSidebar from '../components/layout/PlatformSidebar.vue';
</script>