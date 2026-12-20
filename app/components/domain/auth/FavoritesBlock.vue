<template>
  <div data-testid="favorites-list">
    <p v-if="!auth.isAuthenticated" class="text-sm text-ink-3">
      Войдите, чтобы сохранять любимые товары.
    </p>
    <!-- Избранное существует только у CUSTOMER (backend /client/*): другим ролям
         список не запрашивается, показываем пояснение. -->
    <p v-else-if="!auth.isCustomer" class="text-sm text-ink-3">
      Избранное доступно только клиентам витрины.
    </p>
    <template v-else>
      <AppSkeleton v-if="favorites.loading && favorites.items.length === 0" :lines="2" :height="48" />
      <ul v-else-if="favorites.items.length" class="flex flex-col gap-2">
        <li
          v-for="item in favorites.items"
          :key="item.productId"
          class="flex items-center justify-between gap-3 rounded-lg border border-line p-3 text-sm"
          :data-testid="`favorite-row-${item.productId}`"
        >
          <NuxtLink :to="`/client/menu/${item.slug}`" class="min-w-0 truncate text-ink-1 hover:text-brand">
            {{ item.name }}
          </NuxtLink>
          <AppMoney :amount="item.basePrice" class="shrink-0" />
          <button
            type="button"
            class="btn btn-ghost btn-sm shrink-0"
            :data-testid="`favorite-remove-${item.productId}`"
            @click="onRemove(item.productId)"
          >
            Убрать
          </button>
        </li>
      </ul>
      <p v-else class="text-sm text-ink-3">Пока пусто — нажмите ♡ у товара в меню.</p>
    </template>
  </div>
</template>

<script setup lang="ts">
/** R1.4c: блок избранного профиля (список + удаление). */
import { onMounted } from 'vue';
import { useAuthStore } from '../../../stores/auth';
import { useTenantStore } from '../../../stores/tenant';
import { useFavoritesStore } from '../../../stores/favorites';

const auth = useAuthStore();
const tenant = useTenantStore();
const favorites = useFavoritesStore();

onMounted(() => {
  if (auth.isCustomer) void favorites.load(tenant.slug ?? '').catch(() => undefined);
});

async function onRemove(productId: string): Promise<void> {
  await favorites.remove(tenant.slug ?? '', productId).catch(() => undefined);
}
</script>
