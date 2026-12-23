<script setup lang="ts">
import { useAuthStore } from '../stores/auth';
import { useTenantStore } from '../stores/tenant';
import { useMenu } from '../composables/domain/menu/useMenu';
import { isMockMode } from '../services/mock/mockMode';
import AdSlot from '../components/domain/ads/AdSlot.vue';
import ProductList from '../components/domain/menu/ProductList.vue';
import { formatTodayHours, isOpenAt, normalizeWorkingHours } from '../utils/tenant-hours';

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

// Инфо-полоса: первая зона доставки (реальный API отдаёт одну зону,
// mock-данные — несколько; показываем центральную/первую).
const zone = computed(() => tenant.value?.deliveryZones[0] ?? null);

// «Открыто/Закрыто» и «часы сегодня» — клиентский расчёт (Date): SSR рендерит
// пустое значение, hydration node mismatch исключён; значения появляются
// после монтирования. Авторитетная проверка часов — backend (422 при заказе).
const openNow = ref<boolean | null>(null);
const todayHours = ref<string | null>(null);

function refreshHours(): void {
  const current = tenant.value;
  if (!current) {
    openNow.value = null;
    todayHours.value = null;
    return;
  }
  const hours = normalizeWorkingHours(current.hours);
  const now = new Date();
  openNow.value = isOpenAt(hours, now);
  todayHours.value = formatTodayHours(hours, now, {
    allDay: 'Круглосуточно',
    dayOff: 'Выходной',
  });
}

onMounted(refreshHours);
// Смена тенанта (mock-переключатель, ?tenant=) — пересчитать часы под новым.
watch(() => tenantStore.slug, refreshHours);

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
    <!-- Hero: брендинградиент точки, логотип, статус «Открыто/Закрыто», CTA. -->
    <section class="hero-gradient animate-fade-up relative mb-4 overflow-hidden rounded-card p-5 text-white sm:p-8">
      <div class="blob animate-float -right-8 -top-12 h-44 w-44 bg-white/25" aria-hidden="true" />
      <div
        class="blob blob-accent animate-float -bottom-14 -left-10 h-40 w-40"
        style="animation-delay: -3s"
        aria-hidden="true"
      />
      <div class="relative flex items-start gap-4">
        <img
          v-if="tenant?.branding.logoUrl"
          :src="tenant.branding.logoUrl"
          :alt="`Логотип «${tenant.name}»`"
          class="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-white/40"
        />
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-bold tracking-tight sm:text-3xl" data-testid="storefront-title">
              {{ tenant?.name ?? 'Витрина' }}
            </h1>
            <AppBadge
              v-if="openNow !== null"
              :label="openNow ? 'Открыто' : 'Закрыто'"
              :tone="openNow ? 'success' : 'danger'"
            />
          </div>
          <p class="mt-2 max-w-md text-sm opacity-90">
            Горячая шаурма, напитки и комбо — самовывоз или доставка.
          </p>
        </div>
      </div>
      <NuxtLink to="/client/menu" class="btn relative mt-5 bg-white text-brand hover:bg-white/90">
        Открыть меню
      </NuxtLink>
    </section>

    <!-- Инфо-полоса: мин. заказ, доставка, часы сегодня. -->
    <section
      v-if="tenant"
      class="card mb-6 grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-y-0 sm:divide-x"
    >
      <div class="p-4">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-3">Мин. заказ</p>
        <AppMoney
          v-if="zone"
          :amount="zone.minOrderAmount"
          class="mt-1 block text-base font-semibold text-ink-1"
        />
        <p v-else class="mt-1 text-base font-semibold text-ink-1">—</p>
      </div>
      <div class="p-4">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-3">Доставка</p>
        <p v-if="!zone" class="mt-1 text-base font-semibold text-ink-1">—</p>
        <p v-else-if="zone.deliveryFee === 0" class="mt-1 text-base font-semibold text-success">
          Бесплатно
        </p>
        <AppMoney
          v-else
          :amount="zone.deliveryFee"
          class="mt-1 block text-base font-semibold text-ink-1"
        />
      </div>
      <div class="p-4">
        <p class="text-xs font-medium uppercase tracking-wide text-ink-3">Сегодня</p>
        <p class="mt-1 text-base font-semibold text-ink-1">{{ todayHours ?? '—' }}</p>
      </div>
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