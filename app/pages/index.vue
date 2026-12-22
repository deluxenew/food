<script setup lang="ts">
import { useAuthStore } from '../stores/auth';
import { useTenantStore } from '../stores/tenant';
import { useMenu } from '../composables/domain/menu/useMenu';
import { isMockMode } from '../services/mock/mockMode';
import AdSlot from '../components/domain/ads/AdSlot.vue';
import ProductList from '../components/domain/menu/ProductList.vue';

/**
 * Ролевой хаб «/»: персонал зон редиректится в свои панели,
 * клиенты видят витрину.
 */
definePageMeta({
  layout: 'client',
  middleware: [
    async () => {
      const auth = useAuthStore();
      auth.hydrate();
      if (auth.role === 'platform_admin') {
        return navigateTo('/platform/tenants', { replace: true });
      }
      // Курьер — в свой кабинет: иначе витрина «/» оставляла его без работы.
      if (auth.role === 'courier') {
        return navigateTo('/courier', { replace: true });
      }
      if (auth.role === 'tenant_owner' || auth.role === 'tenant_manager') {
        return navigateTo('/admin', { replace: true });
      }
    },
  ],
});

const tenantStore = useTenantStore();
const tenant = computed(() => tenantStore.current);
const tenantSlug = computed(() => tenantStore.slug);
// Getter, а не снимок: при смене тенанта slug резолвится в момент вызова (P2-2).
const menu = useMenu(computed(() => tenantStore.slug ?? ''));
const featured = computed(() => menu.products.value.slice(0, 6));
const loading = computed(() => menu.loading.value);

// P2-1: «Популярное» грузится на SSR — витрина главной отдаётся с контентом.
// N4: reactive key — при смене тенанта Nuxt перезагрузит данные под новым ключом.
// Mock-режим: см. комментарий в client/menu/index.vue (кэш payload игнорируется).
const mockMode = isMockMode();
await useAsyncData(computed(() => `home-featured:${tenantStore.slug ?? ''}`), async () => {
  if (!tenantStore.slug) return false;
  // Mock-режим: SSR отдаёт дефолты модуля, а клиентская догрузка из
  // sessionStorage откладывается до onMounted — иначе loadAll() выставляет
  // store.loading=true ещё в setup при гидрации → hydration node mismatch.
  if (import.meta.server) await menu.loadAll();
  return true;
}, { getCachedData: mockMode ? () => undefined : undefined });

if (mockMode) {
  const hydrated = ref(false);
  onMounted(() => {
    hydrated.value = true;
    void menu.loadAll();
  });
  watch(
    () => tenantStore.slug,
    () => {
      if (hydrated.value) void menu.loadAll();
    },
  );
}
</script>

<template>
  <div>
    <section class="hero-gradient animate-fade-up relative mb-6 overflow-hidden rounded-card p-5 text-white sm:p-8">
      <div class="blob animate-float -right-8 -top-12 h-44 w-44 bg-white/25" aria-hidden="true" />
      <div
        class="blob blob-accent animate-float -bottom-14 -left-10 h-40 w-40"
        style="animation-delay: -3s"
        aria-hidden="true"
      />
      <h1 class="relative text-2xl font-bold tracking-tight sm:text-3xl" data-testid="storefront-title">
        {{ tenant?.name ?? 'Витрина' }}
      </h1>
      <p class="relative mt-2 max-w-md text-sm opacity-90">
        Горячая шаурма, напитки и комбо — самовывоз или доставка.
      </p>
      <NuxtLink to="/client/menu" class="btn relative mt-5 bg-white text-brand hover:bg-white/90">
        Открыть меню
      </NuxtLink>
    </section>

    <AdSlot
      v-if="tenantSlug"
      :tenant-slug="tenantSlug"
      slot-type="promo_teaser"
      class="mb-6"
    />

    <section>
      <div class="mb-3 flex items-center justify-between">
        <h2 class="text-lg font-semibold text-ink-1">Популярное</h2>
        <NuxtLink to="/client/menu" class="text-sm text-brand">Всё меню →</NuxtLink>
      </div>
      <ProductList :products="featured" :loading="loading" />
    </section>
  </div>
</template>