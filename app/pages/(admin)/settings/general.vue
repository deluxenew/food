<script setup lang="ts">
import { useTenantStore } from '../../../stores/tenant';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const tenant = computed(() => tenantStore.current);

const hoursSummary = computed(() => {
  if (!tenant.value) return '—';
  return Object.entries(tenant.value.hours)
    .map(([day, hours]) => `${day}: ${hours.open ? `${hours.opensAt}–${hours.closesAt}` : 'выходной'}`)
    .join(' · ');
});
</script>

<template>
  <div class="mx-auto max-w-2xl flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Настройки тенанта</h1>

    <section v-if="tenant" class="card flex flex-col gap-3 p-4">
      <h2 class="text-sm font-semibold text-ink-1">{{ tenant.name }}</h2>
      <dl class="space-y-2 text-sm">
        <div class="flex justify-between gap-3">
          <dt class="text-ink-3">Slug</dt>
          <dd><code>{{ tenant.slug }}</code></dd>
        </div>
        <div v-if="tenant.pickupAddress" class="flex justify-between gap-3">
          <dt class="text-ink-3">Адрес самовывоза</dt>
          <dd class="text-right">{{ tenant.pickupAddress }}</dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-ink-3">Email поддержки</dt>
          <dd>{{ tenant.supportEmail ?? '—' }}</dd>
        </div>
        <div class="flex justify-between gap-3">
          <dt class="text-ink-3">Часы работы</dt>
          <dd class="text-right text-xs">{{ hoursSummary }}</dd>
        </div>
        <div v-if="tenant.deliveryZones.length" class="flex justify-between gap-3">
          <dt class="text-ink-3">Зоны доставки</dt>
          <dd class="text-right text-xs">
            {{ tenant.deliveryZones.map((zone) => `${zone.name} (${zone.estimatedMinutes} мин)`).join(', ') }}
          </dd>
        </div>
      </dl>
    </section>

    <section v-if="tenant" class="card flex flex-col gap-2 p-4">
      <h2 class="text-sm font-semibold text-ink-1">Брендинг</h2>
      <div class="flex items-center gap-3 text-sm">
        <span class="h-8 w-8 rounded-lg border border-line" :style="{ backgroundColor: tenant.branding.primaryColor }" />
        <span class="text-ink-3">Основной цвет</span>
        <span class="h-8 w-8 rounded-lg border border-line" :style="{ backgroundColor: tenant.branding.accentColor }" />
        <span class="text-ink-3">Акцент</span>
      </div>
    </section>

    <p class="text-xs text-ink-3">
      Редактирование настроек доступно после подключения backend CRUD (право tenant:settings).
    </p>
  </div>
</template>