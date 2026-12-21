<script setup lang="ts">
/**
 * F-SA4: платформенные пользователи (B-SA1) — кросс-тенантный список с
 * фильтрами, смена роли/статуса, создание владельца и инвайт персонала.
 */
import { usePlatformUsers } from '../../../composables/domain/platform/usePlatformUsers';
import { useTenantsAdmin } from '../../../composables/domain/platform/useTenantsAdmin';
import { useUiStore } from '../../../stores/ui';
import PlatformOwnerForm from '../../../components/domain/platform/PlatformOwnerForm.vue';
import PlatformStaffInviteForm from '../../../components/domain/platform/PlatformStaffInviteForm.vue';
import PlatformUserTable from '../../../components/domain/platform/PlatformUserTable.vue';
import type {
  CreateOwnerRequest,
  CreateOwnerResult,
  PlatformAssignableRole,
  PlatformStaffInviteRequest,
  PlatformStaffInviteResult,
  PlatformUser,
  PlatformUserQuery,
  PlatformUserRole,
} from '../../../types/domains/platform';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const tenantsAdmin = useTenantsAdmin();
const usersAdmin = usePlatformUsers();
const uiStore = useUiStore();

const filterTenantId = ref('');
const filterRole = ref('');
const filterIsActive = ref('');
const search = ref('');

const ownerOpen = ref(false);
const ownerSaving = ref(false);
const createdOwner = ref<CreateOwnerResult | null>(null);

const inviteOpen = ref(false);
const inviteSaving = ref(false);
const inviteResult = ref<PlatformStaffInviteResult | null>(null);

const confirmUser = ref<PlatformUser | null>(null);
const busy = ref(false);

/** Метки фильтров ролей — backend-enum user_role. */
const ROLE_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'SUPER_ADMIN', label: 'Админ платформы' },
  { value: 'TENANT_OWNER', label: 'Владелец' },
  { value: 'MANAGER', label: 'Менеджер' },
  { value: 'STAFF', label: 'Сотрудник' },
  { value: 'COURIER', label: 'Курьер' },
  { value: 'CUSTOMER', label: 'Клиент' },
];

const isActiveOptions: Array<{ value: string; label: string }> = [
  { value: 'true', label: 'Активные' },
  { value: 'false', label: 'Неактивные' },
];

const tenantFilterOptions = computed(() =>
  tenantsAdmin.tenants.value.map((tenant) => ({ value: tenant.id, label: tenant.name })),
);

/** Query из фильтров; search ≤200 — паритет backend platformUserQuerySchema. */
function buildQuery(): PlatformUserQuery {
  return {
    page: 1,
    pageSize: 100,
    ...(filterTenantId.value ? { tenantId: filterTenantId.value } : {}),
    ...(filterRole.value ? { role: filterRole.value as PlatformUserRole } : {}),
    ...(filterIsActive.value ? { isActive: filterIsActive.value === 'true' } : {}),
    ...(search.value.trim() ? { search: search.value.trim().slice(0, 200) } : {}),
  };
}

function applyFilters(): void {
  void usersAdmin.load(buildQuery());
}

onMounted(() => {
  void tenantsAdmin.load();
  applyFilters();
});

function openOwner(): void {
  createdOwner.value = null;
  ownerOpen.value = true;
}

function closeOwner(): void {
  ownerOpen.value = false;
  createdOwner.value = null;
}

function openInvite(): void {
  inviteResult.value = null;
  inviteOpen.value = true;
}

function closeInvite(): void {
  inviteOpen.value = false;
  inviteResult.value = null;
}

async function onCreateOwner(payload: { tenantId: string; request: CreateOwnerRequest }): Promise<void> {
  ownerSaving.value = true;
  try {
    const result = await usersAdmin.createOwner(payload.tenantId, payload.request);
    if (result) {
      createdOwner.value = result;
      uiStore.addToast('Владелец создан', 'success');
    } else {
      uiStore.addToast(usersAdmin.error.value ?? 'Не удалось создать владельца', 'danger');
    }
  } finally {
    ownerSaving.value = false;
  }
}

async function onInvite(request: PlatformStaffInviteRequest): Promise<void> {
  inviteSaving.value = true;
  try {
    const result = await usersAdmin.inviteStaff(request);
    if (result) {
      inviteResult.value = result;
      uiStore.addToast('Инвайт создан', 'success');
    } else {
      uiStore.addToast(usersAdmin.error.value ?? 'Не удалось создать инвайт', 'danger');
    }
  } finally {
    inviteSaving.value = false;
  }
}

async function onRoleChange(user: PlatformUser, role: PlatformAssignableRole): Promise<void> {
  busy.value = true;
  try {
    const updated = await usersAdmin.changeRole(user.id, role);
    if (updated) {
      uiStore.addToast('Роль обновлена', 'success');
      applyFilters();
    } else {
      uiStore.addToast(usersAdmin.error.value ?? 'Не удалось изменить роль', 'danger');
    }
  } finally {
    busy.value = false;
  }
}

async function onConfirmToggle(): Promise<void> {
  const user = confirmUser.value;
  if (!user) return;
  busy.value = true;
  try {
    const updated = await usersAdmin.setStatus(user.id, !user.isActive);
    if (updated) {
      uiStore.addToast(updated.isActive ? 'Пользователь реактивирован' : 'Пользователь деактивирован', 'success');
      applyFilters();
    } else {
      uiStore.addToast(usersAdmin.error.value ?? 'Не удалось изменить статус', 'danger');
    }
  } finally {
    busy.value = false;
    confirmUser.value = null;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Пользователи</h1>
      <div class="flex gap-2">
        <AppButton variant="secondary" label="+ Создать владельца" data-testid="platform-owner-open" @click="openOwner" />
        <AppButton label="+ Пригласить сотрудника" data-testid="platform-invite-open" @click="openInvite" />
      </div>
    </header>

    <div class="flex flex-wrap items-end gap-3" data-testid="platform-users-filters">
      <AppSelect
        v-model="filterTenantId"
        label="Тенант"
        :options="tenantFilterOptions"
        placeholder="Все тенанты"
        test-id="platform-users-filter-tenant"
        @update:model-value="applyFilters"
      />
      <AppSelect
        v-model="filterRole"
        label="Роль"
        :options="ROLE_FILTER_OPTIONS"
        placeholder="Все роли"
        test-id="platform-users-filter-role"
        @update:model-value="applyFilters"
      />
      <AppSelect
        v-model="filterIsActive"
        label="Статус"
        :options="isActiveOptions"
        placeholder="Все"
        test-id="platform-users-filter-status"
        @update:model-value="applyFilters"
      />
      <AppInput
        v-model="search"
        label="Поиск"
        placeholder="Email, имя или телефон"
        test-id="platform-users-search"
        @keyup.enter="applyFilters"
      />
      <AppButton label="Найти" data-testid="platform-users-search-submit" @click="applyFilters" />
    </div>

    <p
      v-if="usersAdmin.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-users-error"
    >
      {{ usersAdmin.error.value }}
    </p>

    <AppSkeleton v-if="usersAdmin.loading.value && usersAdmin.users.value.length === 0" :lines="4" />
    <PlatformUserTable
      v-else
      :users="usersAdmin.users.value"
      @change-role="onRoleChange"
      @toggle-status="confirmUser = $event"
    />

    <!-- Создание владельца существующего тенанта -->
    <AppModal :open="ownerOpen" title="Новый владелец" @close="closeOwner">
      <PlatformOwnerForm
        v-if="!createdOwner"
        :tenants="tenantsAdmin.tenants.value"
        :saving="ownerSaving"
        @submit="onCreateOwner"
        @cancel="closeOwner"
      />
      <div v-else class="flex flex-col gap-3" data-testid="platform-owner-success">
        <p class="text-sm text-ink-1">
          Владелец «{{ createdOwner.user.name }}» ({{ createdOwner.user.email }}) создан для точки
          «{{ createdOwner.user.tenantName }}».
        </p>
        <div
          v-if="createdOwner.temporaryPassword"
          class="rounded-lg border border-line bg-surface-2 p-3 text-sm"
          data-testid="platform-owner-temporary-password"
        >
          <p class="text-xs text-ink-3">Временный пароль — покажите его один раз:</p>
          <code class="break-all font-mono text-ink-1">{{ createdOwner.temporaryPassword }}</code>
        </div>
        <div class="flex justify-end">
          <AppButton label="Закрыть" data-testid="platform-owner-done" @click="closeOwner" />
        </div>
      </div>
    </AppModal>

    <!-- Кросс-тенантный инвайт персонала -->
    <AppModal :open="inviteOpen" title="Инвайт сотрудника" @close="closeInvite">
      <PlatformStaffInviteForm
        v-if="!inviteResult"
        :tenants="tenantsAdmin.tenants.value"
        :saving="inviteSaving"
        @submit="onInvite"
        @cancel="closeInvite"
      />
      <div v-else class="flex flex-col gap-3" data-testid="platform-invite-success">
        <p class="text-sm text-ink-1">Инвайт создан (роль {{ inviteResult.role }}).</p>
        <div class="rounded-lg border border-line bg-surface-2 p-3 text-sm" data-testid="platform-invite-code">
          <p class="text-xs text-ink-3">Код инвайта — показывается один раз, действует 7 дней:</p>
          <code class="break-all font-mono text-ink-1">{{ inviteResult.code }}</code>
        </div>
        <div class="flex justify-end">
          <AppButton label="Закрыть" data-testid="platform-invite-done" @click="closeInvite" />
        </div>
      </div>
    </AppModal>

    <ConfirmDelete
      :open="confirmUser !== null"
      :title="confirmUser?.isActive ? 'Деактивировать пользователя?' : 'Реактивировать пользователя?'"
      :description="confirmUser ? `${confirmUser.name} (${confirmUser.email ?? confirmUser.phone ?? 'без контактов'})` : undefined"
      confirm-label="Подтвердить"
      :loading="busy"
      @cancel="confirmUser = null"
      @confirm="onConfirmToggle"
    />
  </div>
</template>