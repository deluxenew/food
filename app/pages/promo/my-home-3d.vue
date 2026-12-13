<script setup lang="ts">
/**
 * P3-2: лендинг My Home 3D.
 *
 * Mock-кампания camp-3 (слот promo_teaser) ведёт targetUrl на этот путь —
 * раньше страницы не существовало и клик открывал 404. Tenant-контекст
 * резолвится общим middleware (?tenant= / subdomain / default).
 */
import MyHome3DScene from '../../components/domain/ads/MyHome3DScene.vue';

definePageMeta({ layout: 'client' });
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-4" data-testid="promo-my-home-3d">
    <section class="card flex flex-col gap-2 p-5">
      <h1 class="text-xl font-semibold text-ink-1">My Home 3D</h1>
      <p class="text-sm text-ink-2">
        Интерактивное 3D-превью: примерьте оформление вашего дома с продукцией точки.
        Сцена — заглушка; реальная 3D-сцена (Three.js / model-viewer) подключается
        следующим этапом.
      </p>
    </section>

    <ClientOnly>
      <MyHome3DScene />
    </ClientOnly>

    <div class="flex items-center gap-3">
      <NuxtLink to="/client/menu" class="btn bg-brand text-white hover:opacity-90" data-testid="promo-menu-link">
        Открыть меню
      </NuxtLink>
      <NuxtLink to="/" class="text-sm text-brand" data-testid="promo-home-link">На главную</NuxtLink>
    </div>
  </div>
</template>