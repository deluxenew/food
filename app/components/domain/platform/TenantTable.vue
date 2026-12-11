<template>
  <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="tenant-table">
    <template #cell-status="{ row }">
      <TenantStatusBadge :status="row['status'] as TenantStatus" />
    </template>
    <template #cell-revenue30d="{ value }">
      <AppMoney :amount="Number(value ?? 0)" />
    </template>
    <template #cell-actions="{ row }">
      <NuxtLink :to="`/platform/tenants/${row['id']}`" class="btn btn-secondary btn-sm">Открыть</NuxtLink>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
import type { TableColumn } from '../../../types/common';
import type { TenantStatus, TenantSummary } from '../../../types/domains/tenant';

const props = defineProps<{
  tenants: TenantSummary[];
}>();

const columns: TableColumn[] = [
  { key: 'name', label: 'Тенант' },
  { key: 'slug', label: 'Slug' },
  { key: 'status', label: 'Статус' },
  { key: 'planId', label: 'Тариф' },
  { key: 'ordersCount30d', label: 'Заказы (30д)' },
  { key: 'revenue30d', label: 'Выручка (30д)' },
  { key: 'actions', label: '' },
];

const rows = computed<Array<Record<string, string | number | null>>>(() =>
  props.tenants.map((tenant) => ({
    id: tenant.id,
    name: tenant.name,
    slug: tenant.slug,
    status: tenant.status,
    planId: tenant.planId,
    ordersCount30d: tenant.ordersCount30d,
    revenue30d: tenant.revenue30d,
    actions: '',
  })),
);
</script>