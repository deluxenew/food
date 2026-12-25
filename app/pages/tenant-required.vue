<script setup lang="ts">
import { tenantsApi } from '../services/api/endpoints/tenants';
import { useAuthStore } from '../stores/auth';
import TenantStatusBadge from '../components/domain/tenant/TenantStatusBadge.vue';
import RoleLoginLinks from '../components/domain/auth/RoleLoginLinks.vue';
import type { Tenant } from '../types/domains/tenant';

definePageMeta({ layout: 'blank' });

const route = useRoute();
const auth = useAuthStore();
const tenants = ref<Tenant[]>([]);
const loading = ref(true);
const listError = ref<string | null>(null);

/**
 * F5: публичного списка точек нет — /platform/tenants доступен только
 * платформенному администратору. Остальным ролям и гостям API не дёргаем
 * (иначе 403 в консоли и SSR-ошибка), показываем сообщение доступа.
 */
const canList = computed(() => auth.isPlatformAdmin);

const requestedSlug = computed(() => {
  const raw = route.query['requestedSlug'];
  return typeof raw === 'string' ? raw : null;
});

onMounted(async () => {
  auth.hydrate();
  if (!canList.value) {
    loading.value = false;
    return;
  }
  try {
    tenants.value = await tenantsApi.list();
  } catch (error) {
    listError.value = error instanceof Error ? error.message : 'Не удалось загрузить список точек';
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div class="w-full">
    <h1 class="text-lg font-semibold text-ink-1">Выберите точку</h1>
    <p v-if="requestedSlug" class="mt-1 text-sm text-danger" data-testid="tenant-not-found">
      Тенант «{{ requestedSlug }}» не найден.
    </p>
    <p v-else class="mt-1 text-sm text-ink-3">Откройте витрину нужной точки.</p>

    <AppSkeleton v-if="loading" :lines="3" class="mt-4" />

    <!-- F5: не-платформенная роль — список точек недоступен. -->
    <div v-else-if="!canList" class="mt-4 flex flex-col gap-3" data-testid="tenant-list-gated">
      <p class="text-sm text-ink-2">Список точек доступен только платформенному администратору.</p>
      <div class="flex gap-2">
        <NuxtLink to="/admin/login" class="btn btn-secondary btn-sm">Войти как персонал</NuxtLink>
        <NuxtLink to="/client/login" class="btn btn-secondary btn-sm">Войти как клиент</NuxtLink>
      </div>
      <RoleLoginLinks />
    </div>

    <p v-else-if="listError" class="mt-4 text-sm text-danger" data-testid="tenant-list-error">{{ listError }}</p>

    <ul v-else class="mt-4 flex flex-col gap-2">
      <li v-for="tenant in tenants" :key="tenant.id">
        <NuxtLink
          :to="{ path: '/', query: { tenant: tenant.slug } }"
          class="card flex items-center justify-between gap-3 p-3 hover:border-brand"
          data-testid="tenant-choice"
        >
          <div>
            <p class="text-sm font-semibold text-ink-1">{{ tenant.name }}</p>
            <p class="text-xs text-ink-3">{{ tenant.slug }}</p>
          </div>
          <TenantStatusBadge :status="tenant.status" />
        </NuxtLink>
      </li>
    </ul>
  </div>
</template>