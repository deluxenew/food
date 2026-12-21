<template>
  <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="platform-user-table">
    <template #cell-user="{ row }">
      <div class="flex flex-col">
        <span class="font-medium text-ink-1">{{ row['name'] }}</span>
        <span class="text-xs text-ink-3">{{ row['email'] ?? row['phone'] ?? 'без контактов' }}</span>
      </div>
    </template>
    <template #cell-role="{ row }">
      <AppBadge
        :label="ROLE_LABELS[row['role'] as PlatformUserRole]"
        :tone="roleTone(row['role'] as PlatformUserRole)"
        :data-testid="`platform-user-badge-${row['id']}`"
      />
    </template>
    <template #cell-tenant="{ row }">
      <NuxtLink v-if="row['tenantId']" :to="`/platform/tenants/${row['tenantId']}`" class="text-brand hover:underline">
        {{ row['tenantName'] ?? row['tenantSlug'] ?? '—' }}
      </NuxtLink>
      <span v-else class="text-ink-3">—</span>
    </template>
    <template #cell-status="{ row }">
      <AppBadge :label="row['isActive'] ? 'Активен' : 'Деактивирован'" :tone="row['isActive'] ? 'success' : 'neutral'" />
    </template>
    <template #cell-lastLoginAt="{ value }">
      {{ value ? formatDateTime(value as ISODateTime) : '—' }}
    </template>
    <template #cell-actions="{ row }">
      <div class="flex items-center justify-end gap-2">
        <AppSelect
          v-if="isAssignable(row['role'] as PlatformUserRole)"
          :model-value="row['role'] as string"
          :options="assignableRoleOptions"
          :test-id="`platform-user-role-${row['id']}`"
          @update:model-value="onRoleChange(row['id'] as string, $event)"
        />
        <AppButton
          variant="ghost"
          size="sm"
          :label="row['isActive'] ? 'Деактивировать' : 'Реактивировать'"
          :data-testid="`platform-user-toggle-${row['id']}`"
          @click="emit('toggleStatus', row as unknown as PlatformUser)"
        />
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
import type { TableColumn, ISODateTime } from '../../../types/common';
import type { PlatformAssignableRole, PlatformUser, PlatformUserRole } from '../../../types/domains/platform';
import { formatDateTime } from '../../../utils/dates';

const props = defineProps<{
  users: PlatformUser[];
}>();

const emit = defineEmits<{
  changeRole: [user: PlatformUser, role: PlatformAssignableRole];
  toggleStatus: [user: PlatformUser];
}>();

const columns: TableColumn[] = [
  { key: 'user', label: 'Пользователь' },
  { key: 'role', label: 'Роль' },
  { key: 'tenant', label: 'Тенант' },
  { key: 'status', label: 'Статус' },
  { key: 'lastLoginAt', label: 'Последний вход' },
  { key: 'actions', label: 'Действия' },
];

/** Backend-enum user_role → русская метка (паритет admin/settings/staff). */
const ROLE_LABELS: Record<PlatformUserRole, string> = {
  SUPER_ADMIN: 'Админ платформы',
  TENANT_OWNER: 'Владелец',
  MANAGER: 'Менеджер',
  STAFF: 'Сотрудник',
  COURIER: 'Курьер',
  CUSTOMER: 'Клиент',
};

/** Роли, которые платформа выдаёт/меняет (platformUserRoleSchema). */
const ASSIGNABLE_ROLES: PlatformAssignableRole[] = ['TENANT_OWNER', 'MANAGER', 'STAFF', 'COURIER'];
const ASSIGNABLE_SET = new Set<string>(ASSIGNABLE_ROLES);

const assignableRoleOptions: Array<{ value: string; label: string }> = ASSIGNABLE_ROLES.map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
}));

function isAssignable(role: PlatformUserRole): boolean {
  return ASSIGNABLE_SET.has(role);
}

function roleTone(role: PlatformUserRole): 'info' | 'success' | 'warning' | 'neutral' {
  if (role === 'SUPER_ADMIN') return 'warning';
  if (role === 'TENANT_OWNER') return 'info';
  return 'neutral';
}

function onRoleChange(id: string, value: string): void {
  const user = props.users.find((item) => item.id === id);
  if (!user) return;
  if (!isAssignable(value as PlatformUserRole)) return;
  emit('changeRole', user, value as PlatformAssignableRole);
}

/** AppTable ждёт Record<string, unknown>[] — копируем строки под слот-типы. */
const rows = computed<Array<Record<string, unknown>>>(() => props.users.map((user) => ({ ...user })));
</script>