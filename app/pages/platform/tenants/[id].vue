<script setup lang="ts">
import { useTenantsAdmin } from '../../../composables/domain/platform/useTenantsAdmin';
import { useSubscription } from '../../../composables/domain/payments/useSubscription';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import TenantStatusBadge from '../../../components/domain/tenant/TenantStatusBadge.vue';
import PlanSelector from '../../../components/domain/platform/PlanSelector.vue';
import type { TenantStatus } from '../../../types/domains/tenant';
import type { SubscriptionPlanId } from '../../../types/domains/payments';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const route = useRoute();
const tenants = useTenantsAdmin();
const subscription = useSubscription();
const uiStore = useUiStore();

const busy = ref(false);

onMounted(async () => {
  await Promise.all([tenants.loadTenant(String(route.params['id'] ?? '')), subscription.load()]);
  if (!tenants.currentTenant.value) {
    throw createError({ statusCode: 404, statusMessage: 'Тенант не найден' });
  }
});

const tenant = computed(() => tenants.currentTenant.value);
const currentSubscription = computed(() =>
  tenant.value ? subscription.subscriptionFor(tenant.value.slug) : null,
);

async function onStatusChange(status: TenantStatus): Promise<void> {
  if (!tenant.value) return;
  busy.value = true;
  try {
    await tenants.setStatus(tenant.value.id, status);
    uiStore.addToast('Статус тенанта обновлён', 'success');
  } finally {
    busy.value = false;
  }
}

async function onPlanChange(planId: SubscriptionPlanId): Promise<void> {
  if (!tenant.value) return;
  busy.value = true;
  try {
    await subscription.changePlan(tenant.value.slug, planId);
    // F-SA2: карточка перечитывается — tenant.planId отражает новый тариф.
    await tenants.loadTenant(tenant.value.id);
    uiStore.addToast('Тариф изменён', 'success');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl flex flex-col gap-4">
    <NuxtLink to="/platform/tenants" class="text-sm text-brand">← Все тенанты</NuxtLink>

    <AppSkeleton v-if="!tenant" :lines="4" class="mt-2" />

    <template v-else>
      <header class="flex items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-semibold text-ink-1">{{ tenant.name }}</h1>
          <p class="text-xs text-ink-3">
            <code>{{ tenant.slug }}</code> · создан {{ formatDateTime(tenant.createdAt) }}
          </p>
        </div>
        <TenantStatusBadge :status="tenant.status" />
      </header>

      <section class="card flex flex-wrap items-center gap-2 p-4">
        <!-- F-SA2: pending offered как текущее состояние; backend PATCH /status
             принимает только ACTIVE/SUSPENDED/CANCELLED → кнопка disabled. -->
        <AppButton
          v-for="status in (['pending', 'active', 'suspended', 'archived'] as TenantStatus[])"
          :key="status"
          size="sm"
          :variant="status === tenant.status ? 'secondary' : 'ghost'"
          :loading="busy"
          :disabled="status === 'pending'"
          :data-testid="`tenant-status-${status}`"
          @click="onStatusChange(status)"
        >
          {{ status }}
        </AppButton>
        <p class="w-full text-xs text-ink-3">
          Статус pending нельзя установить через API — backend принимает ACTIVE/SUSPENDED/CANCELLED.
        </p>
      </section>

      <section v-if="currentSubscription" class="card flex flex-col gap-2 p-4">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-ink-1">Подписка</h2>
          <p class="text-xs text-ink-3">Продление: {{ formatDateTime(currentSubscription.renewsAt) }}</p>
        </div>
        <PlanSelector
          :plans="subscription.plans.value"
          :current-plan-id="currentSubscription.planId"
          @select="onPlanChange"
        />
      </section>

      <section v-if="tenant" class="card p-4 text-sm">
        <h2 class="mb-2 text-sm font-semibold text-ink-1">Брендинг</h2>
        <div class="flex items-center gap-3">
          <span class="h-8 w-8 rounded-lg border border-line" :style="{ backgroundColor: tenant.branding.primaryColor }" />
          <span class="h-8 w-8 rounded-lg border border-line" :style="{ backgroundColor: tenant.branding.accentColor }" />
          <span class="text-xs text-ink-3">
            Тариф: {{ tenant.planId }} · адрес: {{ tenant.pickupAddress }}
          </span>
        </div>
      </section>
    </template>
  </div>
</template>