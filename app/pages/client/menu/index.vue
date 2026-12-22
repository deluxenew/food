<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';
import { useMenu } from '../../../composables/domain/menu/useMenu';
import { isMockMode } from '../../../services/mock/mockMode';
import { applyProductFilters } from '../../../composables/domain/menu/useProductFilters';
import CategoryNav from '../../../components/domain/menu/CategoryNav.vue';
import ProductList from '../../../components/domain/menu/ProductList.vue';

definePageMeta({ layout: 'client' });

const tenantStore = useTenantStore();
const tenantSlug = computed(() => tenantStore.slug ?? '');
// Getter, а не снимок: slug резолвится в момент вызова (P2-2).
const menu = useMenu(tenantSlug);

// P2-1: данные грузятся на SSR — меню попадает в HTML (crawlable, без пустого flash).
// На клиенте handler не повторяется: результат уже в payload.
// N4: reactive key — при смене тенанта Nuxt перезагрузит меню под новым ключом.
// Mock-режим: SSR отдаёт дефолты модуля (на сервере нет sessionStorage), а мутации
// админ-CRUD живут в sessionStorage браузера — игнор кэша payload заставляет
// клиентский handler отработать заново и показать актуальные данные.
const mockMode = isMockMode();
await useAsyncData(computed(() => `menu:${tenantSlug.value}`), async () => {
  if (!tenantSlug.value) return false;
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
  watch(tenantSlug, () => {
    if (hydrated.value) void menu.loadAll();
  });
}

const search = ref('');
const activeCategoryId = ref<string | null>(null);

const filtered = computed(() =>
  applyProductFilters(menu.products.value, {
    search: search.value || undefined,
    categoryId: activeCategoryId.value ?? undefined,
    onlyAvailable: true,
  }),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <h1 class="text-xl font-semibold text-ink-1">Меню</h1>
      <AppInput v-model="search" placeholder="Поиск по меню" class="sm:w-64" data-testid="menu-search" />
    </div>

    <!-- Sticky-полоса категорий (A7): прилипает под шапкой (ClientHeader —
         sticky top-0 z-30, высота ~57px; top-14 = 56px — пара пикселей под
         шапкой, чипы видны полностью). Фон — фон страницы, чтобы карточки
         при скролле не просвечивали. -->
    <div class="sticky top-14 z-10 -mx-4 border-b border-line bg-surface-2 px-4 py-2">
      <CategoryNav
        :categories="menu.categories.value"
        :active-category-id="activeCategoryId"
        @select="activeCategoryId = $event"
      />
    </div>

    <ProductList :products="filtered" :loading="menu.loading.value" />
  </div>
</template>