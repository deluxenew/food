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
// Payload-кэш НЕ игнорируем даже в mock-режиме: при гидрации initial-fetch
// откладывается до onBeforeMount (Nuxt asyncData), а await резолвится раньше —
// с sync-проверкой «не найден» это гарантированный 404 на существующий товар
// (data === undefined до завершения отложенного fetch). SSR выполняется на
// каждый request, поэтому payload всегда свежий. На сервере в mock-режиме не
// 404-им, иначе товар, которого нет в модульных данных, отдаст error-page.
const mockMode = isMockMode();
const { data: product } = await useAsyncData(computed(() => `product:${tenantStore.slug ?? ''}:${slug}`), () =>
  menu.loadProduct(slug),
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