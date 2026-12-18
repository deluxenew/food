<script setup lang="ts">
/**
 * R1.3b: управление персоналом тенанта — список, инвайт, смена роли,
 * де-/реактивация. OWNER — полный доступ; MANAGER — read-only (мутации скрыты).
 */
import { onMounted, ref } from 'vue';
import { staffApi } from '../../../services/api/endpoints/staff';
import { useAuthStore } from '../../../stores/auth';
import { useTenantStore } from '../../../stores/tenant';
import { useUiStore } from '../../../stores/ui';
import { hasPermission } from '../../../utils/permissions';
import type { StaffInviteResult, StaffMember, StaffRole } from '../../../types/domains/auth';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const auth = useAuthStore();
const tenant = useTenantStore();
const uiStore = useUiStore();
auth.hydrate();

const canEdit = computed(() => hasPermission(auth.role, 'tenant:settings'));
const members = ref<StaffMember[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const inviteOpen = ref(false);
const inviteContact = ref('');
const inviteRole = ref<Exclude<StaffRole, 'TENANT_OWNER'>>('STAFF');
const inviteResult = ref<StaffInviteResult | null>(null);
const inviteError = ref<string | null>(null);
const inviteBusy = ref(false);
const confirmId = ref<string | null>(null);
const busyId = ref<string | null>(null);

const ROLE_LABELS: Record<StaffRole, string> = {
  TENANT_OWNER: 'Владелец',
  MANAGER: 'Менеджер',
  STAFF: 'Сотрудник',
  COURIER: 'Курьер',
};

function tenantSlug(): string {
  return tenant.slug ?? auth.user?.tenantSlug ?? 'demo-shaurma';
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = null;
  try {
    members.value = await staffApi.list(tenantSlug());
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить персонал';
  } finally {
    loading.value = false;
  }
}

onMounted(load);

async function onInvite(): Promise<void> {
  inviteError.value = null;
  const contact = inviteContact.value.trim();
  if (!contact) {
    inviteError.value = 'Укажите email или телефон';
    return;
  }
  const input = contact.includes('@') ? { email: contact } : { phone: contact };
  inviteBusy.value = true;
  try {
    inviteResult.value = await staffApi.invite(tenantSlug(), { ...input, role: inviteRole.value });
    await load();
  } catch (cause) {
    inviteError.value = cause instanceof Error ? cause.message : 'Не удалось пригласить сотрудника';
  } finally {
    inviteBusy.value = false;
  }
}

function openInvite(): void {
  inviteResult.value = null;
  inviteError.value = null;
  inviteContact.value = '';
  inviteOpen.value = true;
}

async function onRole(member: StaffMember, role: StaffRole): Promise<void> {
  busyId.value = member.id;
  error.value = null;
  try {
    const updated = await staffApi.changeRole(tenantSlug(), member.id, role);
    members.value = members.value.map((m) => (m.id === updated.id ? updated : m));
    uiStore.addToast('Роль обновлена', 'success');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось изменить роль';
  } finally {
    busyId.value = null;
  }
}

async function onConfirmActive(): Promise<void> {
  const id = confirmId.value;
  if (!id) return;
  const member = members.value.find((m) => m.id === id);
  busyId.value = id;
  error.value = null;
  try {
    const updated = await staffApi.setActive(tenantSlug(), id, !member?.isActive);
    members.value = members.value.map((m) => (m.id === updated.id ? updated : m));
    uiStore.addToast(updated.isActive ? 'Сотрудник реактивирован' : 'Сотрудник деактивирован', 'success');
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось изменить состояние сотрудника';
  } finally {
    busyId.value = null;
    confirmId.value = null;
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Персонал</h1>
    <p v-if="!canEdit" class="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-2" data-testid="staff-readonly">
      Режим только для чтения: состав и роли меняет владелец точки.
    </p>

    <div class="flex items-center justify-between">
      <AppButton v-if="canEdit" size="sm" data-testid="staff-invite" @click="openInvite">Пригласить</AppButton>
    </div>
    <p v-if="error" class="text-sm text-danger" data-testid="staff-error">{{ error }}</p>

    <ul v-if="members.length" class="flex flex-col gap-2" data-testid="staff-list">
      <li
        v-for="member in members"
        :key="member.id"
        class="card flex flex-wrap items-center gap-3 p-3"
        :data-testid="`staff-row-${member.id}`"
      >
        <div class="min-w-0 flex-1">
          <p class="text-sm font-medium text-ink-1">{{ member.name }}</p>
          <p class="truncate text-xs text-ink-3">{{ member.email ?? member.phone ?? 'без контактов' }}</p>
        </div>
        <AppBadge :label="ROLE_LABELS[member.role]" :tone="member.isActive ? 'info' : 'neutral'" />
        <AppBadge v-if="!member.isActive" label="неактивен" tone="danger" />

        <template v-if="canEdit">
          <AppSelect
            v-if="member.role !== 'TENANT_OWNER' || members.filter((m) => m.role === 'TENANT_OWNER' && m.isActive).length > 1"
            v-model="member.role"
            label="Роль"
            :options="[
              { value: 'TENANT_OWNER', label: 'Владелец' },
              { value: 'MANAGER', label: 'Менеджер' },
              { value: 'STAFF', label: 'Сотрудник' },
              { value: 'COURIER', label: 'Курьер' },
            ]"
            :test-id="`staff-role-${member.id}`"
            :disabled="busyId === member.id"
            @update:model-value="onRole(member, $event as StaffRole)"
          />
          <AppButton
            v-if="member.isActive"
            size="sm"
            variant="ghost"
            :data-testid="`staff-deactivate-${member.id}`"
            @click="confirmId = member.id"
          >
            Деактивировать
          </AppButton>
          <AppButton
            v-else
            size="sm"
            variant="ghost"
            :data-testid="`staff-reactivate-${member.id}`"
            @click="confirmId = member.id"
          >
            Реактивировать
          </AppButton>
        </template>
      </li>
    </ul>
    <p v-else-if="!loading" class="text-sm text-ink-3">Персонал не загружен.</p>

    <!-- Модалка инвайта -->
    <div v-if="inviteOpen" class="card flex flex-col gap-3 p-4" data-testid="staff-invite-modal">
      <h2 class="text-base font-semibold text-ink-1">Пригласить сотрудника</h2>
      <AppInput v-model="inviteContact" label="Email или телефон" test-id="staff-invite-contact" />
      <AppSelect
        v-model="inviteRole"
        label="Роль"
        :options="[
          { value: 'MANAGER', label: 'Менеджер' },
          { value: 'STAFF', label: 'Сотрудник' },
          { value: 'COURIER', label: 'Курьер' },
        ]"
        test-id="staff-invite-role"
      />
      <p v-if="inviteError" class="text-sm text-danger" data-testid="staff-invite-error">{{ inviteError }}</p>
      <div v-if="inviteResult" class="rounded-lg border border-brand bg-brand-soft p-3" data-testid="staff-invite-link">
        <p class="text-sm font-medium text-ink-1">Ссылка для приглашения:</p>
        <a :href="`/admin/accept-invite?code=${encodeURIComponent(inviteResult.code)}`" class="break-all text-sm text-brand">
          {{ `/admin/accept-invite?code=${inviteResult.code}` }}
        </a>
        <p class="mt-1 text-xs text-ink-3">Действует до {{ new Date(inviteResult.expiresAt).toLocaleString('ru-RU') }}. Код показывается один раз.</p>
      </div>
      <div class="flex gap-2">
        <AppButton size="sm" :loading="inviteBusy" data-testid="staff-invite-submit" @click="onInvite">Создать инвайт</AppButton>
        <AppButton size="sm" variant="ghost" data-testid="staff-invite-close" @click="inviteOpen = false">Закрыть</AppButton>
      </div>
    </div>

    <ConfirmDelete
      :open="confirmId !== null"
      :title="members.find((m) => m.id === confirmId)?.isActive ? 'Деактивировать сотрудника?' : 'Реактивировать сотрудника?'"
      confirm-label="Подтвердить"
      @cancel="confirmId = null"
      @confirm="onConfirmActive"
    />
  </div>
</template>
