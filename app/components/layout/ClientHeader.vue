<template>
  <header class="glass sticky top-0 z-30 border-b border-line">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
      <NuxtLink to="/client/menu" class="shrink-0">
        <TenantBrand />
      </NuxtLink>

      <nav class="hidden items-center gap-4 text-sm text-ink-2 sm:flex">
        <NuxtLink to="/client/menu" class="hover:text-ink-1">Меню</NuxtLink>
        <NuxtLink to="/client/orders" class="hover:text-ink-1">Мои заказы</NuxtLink>
        <NuxtLink to="/client/profile" class="hover:text-ink-1">Профиль</NuxtLink>
      </nav>

      <div class="flex items-center gap-2">
        <TenantQuickSwitch />
        <ClientOnly>
          <NuxtLink
            v-if="!auth.isAuthenticated"
            to="/client/login"
            class="btn btn-ghost btn-sm"
            data-testid="header-login"
          >
            Войти
          </NuxtLink>
          <template #fallback><span aria-hidden="true"></span></template>
        </ClientOnly>
        <NotificationBell />
        <button type="button" class="btn btn-ghost btn-sm" aria-label="Переключить тему" @click="theme.toggle()">
          <!-- Иконка зависит от сохранённой темы (localStorage) — только клиент, иначе hydration mismatch. -->
          <ClientOnly>
            <span>{{ theme.mode.value === 'dark' ? '☀' : '☾' }}</span>
            <template #fallback><span aria-hidden="true">☾</span></template>
          </ClientOnly>
        </button>
        <NuxtLink to="/client/cart" class="btn btn-secondary btn-sm relative" data-testid="cart-link">
          Корзина
          <ClientOnly>
            <span
              v-if="cart.itemCount.value > 0"
              class="animate-pop absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-xs font-semibold text-white"
              data-testid="cart-count"
            >
              {{ cart.itemCount.value }}
            </span>
          </ClientOnly>
        </NuxtLink>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { useCart } from '../../composables/useCart';
import { useTheme } from '../../composables/useTheme';
import { useAuthStore } from '../../stores/auth';
import TenantQuickSwitch from './TenantQuickSwitch.vue';

const cart = useCart();
const theme = useTheme();
const auth = useAuthStore();

onMounted(() => {
  auth.hydrate();
});
</script>