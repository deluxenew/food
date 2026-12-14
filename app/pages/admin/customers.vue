<script setup lang="ts">
import { useTenantStore } from '../../stores/tenant';
import { useOrders } from '../../composables/domain/orders/useOrders';
import type { TableColumn } from '../../types/common';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const orders = useOrders(() => tenantStore.slug ?? '');

const columns: TableColumn[] = [
  { key: 'name', label: 'Клиент' },
  { key: 'phone', label: 'Телефон' },
  { key: 'orders', label: 'Заказов' },
  { key: 'spent', label: 'Сумма заказов' },
];

onMounted(() => {
  if (tenantStore.slug) {
    void orders.load();
  }
});

/** Клиенты выводятся из истории заказов (отдельного сервиса пока нет). */
const rows = computed<Array<Record<string, unknown>>>(() => {
  const customers = new Map<string, { name: string; phone: string; orders: number; spent: number }>();
  for (const order of orders.orders.value) {
    const key = order.customerPhone ?? order.customerName ?? 'guest';
    const entry = customers.get(key) ?? {
      name: order.customerName ?? 'Гость',
      phone: order.customerPhone ?? '—',
      orders: 0,
      spent: 0,
    };
    entry.orders += 1;
    entry.spent += order.total;
    customers.set(key, entry);
  }
  return [...customers.entries()].map(([id, customer]) => ({
    id,
    name: customer.name,
    phone: customer.phone,
    orders: customer.orders,
    spent: customer.spent,
  }));
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Клиенты</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="customers-table">
      <template #cell-spent="{ value }">
        <AppMoney :amount="Number(value ?? 0)" />
      </template>
    </AppTable>
  </div>
</template>