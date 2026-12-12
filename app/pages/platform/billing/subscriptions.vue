<script setup lang="ts">
import { useSubscription } from '../../../composables/domain/payments/useSubscription';
import { formatDateTime } from '../../../utils/dates';
import type { BadgeTone, TableColumn } from '../../../types/common';
import type { SubscriptionStatus } from '../../../types/domains/payments';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const STATUS_META: Record<SubscriptionStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Активна', tone: 'success' },
  past_due: { label: 'Просрочена', tone: 'warning' },
  cancelled: { label: 'Отменена', tone: 'danger' },
};

const subscription = useSubscription();

const columns: TableColumn[] = [
  { key: 'tenantSlug', label: 'Тенант' },
  { key: 'plan', label: 'Тариф' },
  { key: 'price', label: 'Цена/мес' },
  { key: 'status', label: 'Статус' },
  { key: 'renewsAt', label: 'Продление' },
];

onMounted(() => {
  void subscription.load();
});

function planLabel(planId: string): string {
  return subscription.plans.value.find((plan) => plan.id === planId)?.name ?? planId;
}

function planPrice(planId: string): number {
  return subscription.plans.value.find((plan) => plan.id === planId)?.pricePerMonth ?? 0;
}

const rows = computed<Array<Record<string, unknown>>>(() =>
  subscription.subscriptions.value.map((entry) => ({
    id: entry.tenantSlug,
    tenantSlug: entry.tenantSlug,
    plan: planLabel(entry.planId),
    price: planPrice(entry.planId),
    status: entry.status,
    renewsAt: formatDateTime(entry.renewsAt),
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Billing — подписки</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="subscriptions-table">
      <template #cell-price="{ value }">
        <AppMoney :amount="Number(value ?? 0)" />
      </template>
      <template #cell-status="{ row }">
        <AppBadge
          :label="STATUS_META[row['status'] as SubscriptionStatus].label"
          :tone="STATUS_META[row['status'] as SubscriptionStatus].tone"
        />
      </template>
    </AppTable>

    <p class="text-xs text-ink-3">Смена тарифа выполняется на странице тенанта.</p>
  </div>
</template>