<script setup lang="ts">
/**
 * F-SA5: платформенные подписки (B-SA2) — продление/отмена/восстановление
 * + таблица инвойсов с фильтрами. CANCELLED у подписки НЕ отменяет тенант.
 */
import { useSubscription } from '../../../composables/domain/payments/useSubscription';
import { useTenantsAdmin } from '../../../composables/domain/platform/useTenantsAdmin';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import type { BadgeTone, ISODateTime, TableColumn } from '../../../types/common';
import type { InvoiceStatus, SubscriptionStatus, TenantSubscription } from '../../../types/domains/payments';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const STATUS_META: Record<SubscriptionStatus, { label: string; tone: BadgeTone }> = {
  active: { label: 'Активна', tone: 'success' },
  past_due: { label: 'Просрочена', tone: 'warning' },
  cancelled: { label: 'Отменена', tone: 'danger' },
};

const INVOICE_STATUS_META: Record<InvoiceStatus, { label: string; tone: BadgeTone }> = {
  PENDING: { label: 'Ожидает оплаты', tone: 'warning' },
  PAID: { label: 'Оплачен', tone: 'success' },
  VOID: { label: 'Аннулирован', tone: 'neutral' },
};

const subscription = useSubscription();
const tenantsAdmin = useTenantsAdmin();
const uiStore = useUiStore();

const filterInvoiceTenantId = ref('');
const filterInvoiceStatus = ref('');
const cancelTarget = ref<TenantSubscription | null>(null);
const busy = ref(false);

const columns: TableColumn[] = [
  { key: 'tenantSlug', label: 'Тенант' },
  { key: 'plan', label: 'Тариф' },
  { key: 'price', label: 'Цена/мес' },
  { key: 'status', label: 'Статус' },
  { key: 'renewsAt', label: 'Продление' },
  { key: 'actions', label: 'Действия' },
];

const invoiceColumns: TableColumn[] = [
  { key: 'tenantName', label: 'Тенант' },
  { key: 'amount', label: 'Сумма' },
  { key: 'status', label: 'Статус' },
  { key: 'provider', label: 'Провайдер' },
  { key: 'paidAt', label: 'Оплачен' },
  { key: 'createdAt', label: 'Создан' },
];

onMounted(() => {
  void subscription.load();
  void tenantsAdmin.load();
  void subscription.loadInvoices();
});

function planLabel(planId: string): string {
  return subscription.plans.value.find((plan) => plan.id === planId)?.name ?? planId;
}

function planPrice(planId: string): number {
  return subscription.plans.value.find((plan) => plan.id === planId)?.pricePerMonth ?? 0;
}

const rows = computed<Array<Record<string, unknown>>>(() =>
  subscription.subscriptions.value.map((entry) => ({
    id: entry.id,
    tenantSlug: entry.tenantSlug,
    plan: planLabel(entry.planId),
    price: planPrice(entry.planId),
    status: entry.status,
    renewsAt: formatDateTime(entry.renewsAt),
  })),
);

const invoiceRows = computed<Array<Record<string, unknown>>>(() =>
  subscription.invoices.value.map((invoice) => ({
    id: invoice.id,
    tenantName: invoice.tenantName,
    amount: invoice.amount,
    status: invoice.status,
    provider: invoice.provider,
    paidAt: invoice.paidAt ? formatDateTime(invoice.paidAt as ISODateTime) : '—',
    createdAt: formatDateTime(invoice.createdAt),
  })),
);

const tenantFilterOptions = computed(() =>
  tenantsAdmin.tenants.value.map((tenant) => ({ value: tenant.id, label: tenant.name })),
);

const invoiceStatusOptions: Array<{ value: string; label: string }> = [
  { value: 'PENDING', label: 'Ожидает оплаты' },
  { value: 'PAID', label: 'Оплачен' },
  { value: 'VOID', label: 'Аннулирован' },
];

function applyInvoiceFilters(): void {
  void subscription.loadInvoices({
    ...(filterInvoiceTenantId.value ? { tenantId: filterInvoiceTenantId.value } : {}),
    ...(filterInvoiceStatus.value ? { status: filterInvoiceStatus.value as InvoiceStatus } : {}),
  });
}

async function onRenew(id: string): Promise<void> {
  busy.value = true;
  try {
    const updated = await subscription.renew(id);
    if (updated) {
      uiStore.addToast('Подписка продлена на 30 дней', 'success');
      // Продление создаёт PENDING-инвойс — перечитываем таблицу.
      await subscription.loadInvoices();
    } else {
      uiStore.addToast(subscription.error.value ?? 'Не удалось продлить подписку', 'danger');
    }
  } finally {
    busy.value = false;
  }
}

async function onCancelConfirm(): Promise<void> {
  const target = cancelTarget.value;
  if (!target) return;
  busy.value = true;
  try {
    const updated = await subscription.setStatus(target.id, 'CANCELLED');
    if (updated) {
      uiStore.addToast('Подписка отменена (тенант не тронут)', 'success');
    } else {
      uiStore.addToast(subscription.error.value ?? 'Не удалось отменить подписку', 'danger');
    }
  } finally {
    busy.value = false;
    cancelTarget.value = null;
  }
}

async function onRestore(id: string): Promise<void> {
  busy.value = true;
  try {
    const updated = await subscription.setStatus(id, 'ACTIVE');
    if (updated) {
      uiStore.addToast('Подписка восстановлена', 'success');
    } else {
      uiStore.addToast(subscription.error.value ?? 'Не удалось восстановить подписку', 'danger');
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Billing — подписки</h1>
    </header>

    <p
      v-if="subscription.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-subscriptions-error"
    >
      {{ subscription.error.value }}
    </p>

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
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-2">
          <AppButton
            variant="secondary"
            size="sm"
            label="Продлить"
            :data-testid="`platform-sub-renew-${row['id']}`"
            @click="onRenew(String(row['id']))"
          />
          <AppButton
            v-if="row['status'] !== 'cancelled'"
            variant="ghost"
            size="sm"
            label="Отменить"
            :data-testid="`platform-sub-cancel-${row['id']}`"
            @click="cancelTarget = subscription.subscriptions.value.find((item) => item.id === row['id']) ?? null"
          />
          <AppButton
            v-else
            variant="ghost"
            size="sm"
            label="Восстановить"
            :data-testid="`platform-sub-restore-${row['id']}`"
            @click="onRestore(String(row['id']))"
          />
        </div>
      </template>
    </AppTable>

    <p class="text-xs text-ink-3">
      Смена тарифа выполняется на странице тенанта. Отмена подписки не отменяет тенант —
      отмена точки отдельна (страница тенанта).
    </p>

    <section class="flex flex-col gap-3" data-testid="invoices-section">
      <h2 class="text-base font-semibold text-ink-1">Инвойсы</h2>
      <div class="flex flex-wrap items-end gap-3">
        <AppSelect
          v-model="filterInvoiceTenantId"
          label="Тенант"
          :options="tenantFilterOptions"
          placeholder="Все тенанты"
          test-id="invoices-filter-tenant"
          @update:model-value="applyInvoiceFilters"
        />
        <AppSelect
          v-model="filterInvoiceStatus"
          label="Статус"
          :options="invoiceStatusOptions"
          placeholder="Все"
          test-id="invoices-filter-status"
          @update:model-value="applyInvoiceFilters"
        />
        <AppButton label="Применить" data-testid="invoices-filter-apply" @click="applyInvoiceFilters" />
      </div>

      <AppTable :columns="invoiceColumns" :rows="invoiceRows" row-key="id" data-testid="invoices-table">
        <template #cell-amount="{ value }">
          <AppMoney :amount="Number(value ?? 0)" />
        </template>
        <template #cell-status="{ row }">
          <AppBadge
            :label="INVOICE_STATUS_META[row['status'] as InvoiceStatus].label"
            :tone="INVOICE_STATUS_META[row['status'] as InvoiceStatus].tone"
          />
        </template>
      </AppTable>
    </section>

    <ConfirmDelete
      :open="cancelTarget !== null"
      title="Отменить подписку?"
      :description="
        cancelTarget
          ? `Подписка «${cancelTarget.tenantSlug}» будет отменена. Тенант НЕ отменяется — это отдельная операция.`
          : undefined
      "
      confirm-label="Отменить подписку"
      :loading="busy"
      @cancel="cancelTarget = null"
      @confirm="onCancelConfirm"
    />
  </div>
</template>