<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import { usePayments } from '../../composables/domain/payments/usePayments';
import { formatDateTime } from '../../utils/dates';
import PaymentStatusBadge from '../../components/domain/payments/PaymentStatusBadge.vue';
import type { TableColumn } from '../../types/common';
import type { Payment } from '../../types/domains/payments';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const payments = usePayments(() => tenantStore.slug ?? '');

const columns: TableColumn[] = [
  { key: 'createdAt', label: 'Когда' },
  { key: 'orderId', label: 'Заказ' },
  { key: 'method', label: 'Способ' },
  { key: 'amount', label: 'Сумма' },
  { key: 'status', label: 'Статус' },
];

onMounted(() => {
  if (tenantStore.slug) {
    void payments.load();
  }
});

function methodLabel(methodId: string): string {
  return payments.methodById(methodId)?.label ?? '—';
}

const rows = computed<Array<Record<string, unknown>>>(() =>
  payments.payments.value.map((payment) => ({
    id: payment.id,
    createdAt: formatDateTime(payment.createdAt),
    orderId: payment.orderId,
    method: methodLabel(payment.methodId),
    amount: payment.amount,
    payment,
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Платежи</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="payments-table">
      <template #cell-amount="{ value }">
        <AppMoney :amount="Number(value ?? 0)" />
      </template>
      <template #cell-status="{ row }">
        <PaymentStatusBadge :status="(row['payment'] as Payment).status" />
      </template>
    </AppTable>

    <p class="text-xs text-ink-3">
      Онлайн-эквайринг подключается через payment intent (placeholder в usePayments).
    </p>
  </div>
</template>