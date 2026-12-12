<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenu } from '../../../composables/domain/menu/useMenu';
import ProductDetail from '../../../components/domain/menu/ProductDetail.vue';

definePageMeta({ layout: 'client' });

const route = useRoute();
const tenantStore = useTenantStore();
const menu = useMenu(tenantStore.slug ?? '');

const product = ref<Awaited<ReturnType<typeof menu.loadProduct>>>(null);
const loading = ref(true);

onMounted(async () => {
  const slug = String(route.params['slug'] ?? '');
  product.value = tenantStore.slug ? await menu.loadProduct(slug) : null;
  loading.value = false;
  if (!product.value) {
    throw createError({ statusCode: 404, statusMessage: 'Товар не найден' });
  }
});
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/client/menu" class="text-sm text-brand">← Назад в меню</NuxtLink>
    <AppSkeleton v-if="loading" :lines="5" class="mt-4" />
    <ProductDetail v-else-if="product" :product="product" class="mt-3" />
  </div>
</template>