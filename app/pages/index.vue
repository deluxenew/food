<script setup lang="ts">
import { useAuthStore } from '../stores/auth';
import { useTenantStore } from '../stores/tenant';
import { useMenu } from '../composables/domain/menu/useMenu';
import AdSlot from '../components/domain/ads/AdSlot.vue';
import ProductList from '../components/domain/menu/ProductList.vue';

/**
 * Ролевой хаб «/»: персонал зон редиректится в свои панели,
 * клиенты видят витрину.
 */
definePageMeta({
  layout: 'client',
  middleware: [
    'tenant',
    async () => {
      const auth = useAuthStore();
      auth.hydrate();
      if (auth.role === 'platform_admin') {
        return navigateTo('/platform/tenants', { replace: true });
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
const menu = useMenu(tenantStore.slug ?? '');
const featured = computed(() => menu.products.value.slice(0, 6));
const loading = computed(() => menu.loading.value);

onMounted(() => {
  if (tenantStore.slug) {
    void menu.loadAll();
  }
});
</script>

<template>
  <div>
    <section class="tenant-brand-bg mb-6 rounded-card p-6 text-white">
      <h1 class="text-2xl font-bold" data-testid="storefront-title">{{ tenant?.name ?? 'Витрина' }}</h1>
      <p class="mt-1 text-sm opacity-90">
        Горячая шаурма, напитки и комбо — самовывоз или доставка.
      </p>
      <NuxtLink to="/menu" class="btn mt-4 bg-white/15 hover:bg-white/25 text-white">Открыть меню</NuxtLink>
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
        <NuxtLink to="/menu" class="text-sm text-brand">Всё меню →</NuxtLink>
      </div>
      <ProductList :products="featured" :loading="loading" />
    </section>
  </div>
</template>