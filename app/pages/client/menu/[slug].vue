<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenu } from '../../../composables/domain/menu/useMenu';
import { isMockMode } from '../../../services/mock/mockMode';
import ProductDetail from '../../../components/domain/menu/ProductDetail.vue';

definePageMeta({ layout: 'client' });

const route = useRoute();
const tenantStore = useTenantStore();
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const menu = useMenu(computed(() => tenantStore.slug ?? ''));
const slug = String(route.params['slug'] ?? '');

// P2-1: товар рендерится на SSR — контент виден в HTML, а не после гидрации.
// N4: reactive key — при смене тенанта Nuxt перезагрузит товар под новым ключом.
// Mock-режим: кэш payload игнорируется (см. client/menu/index.vue); на сервере
// не 404-им, иначе свежесозданный товар отдаст error-page вместо гидрации.
const mockMode = isMockMode();
const { data: product } = await useAsyncData(computed(() => `product:${tenantStore.slug ?? ''}:${slug}`), () =>
  menu.loadProduct(slug),
  { getCachedData: mockMode ? () => undefined : undefined },
);

if (!product.value && !(import.meta.server && mockMode)) {
  throw createError({ statusCode: 404, statusMessage: 'Товар не найден' });
}
</script>

<template>
  <div class="mx-auto max-w-2xl">
    <NuxtLink to="/client/menu" class="text-sm text-brand">← Назад в меню</NuxtLink>
    <AppSkeleton v-if="!product" :lines="5" class="mt-4" />
    <ProductDetail v-else-if="product" :product="product" class="mt-3" />
  </div>
</template>