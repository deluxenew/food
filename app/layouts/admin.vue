<template>
  <div class="flex h-screen overflow-hidden bg-surface-2">
    <AdminSidebar />
    <div class="flex min-w-0 flex-1 flex-col">
      <AdminTopbar />
      <main class="animate-fade-in flex-1 overflow-y-auto p-4 lg:p-6">
        <slot />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import AdminSidebar from '../components/layout/AdminSidebar.vue';
import AdminTopbar from '../components/layout/AdminTopbar.vue';
</script>