<script setup lang="ts">
import { useTenantsAdmin } from '../../../composables/domain/platform/useTenantsAdmin';
import { useUiStore } from '../../../stores/ui';
import TenantTable from '../../../components/domain/platform/TenantTable.vue';
import TenantCreateForm from '../../../components/domain/platform/TenantCreateForm.vue';
import type { CreateTenantRequest, CreateTenantResult } from '../../../types/domains/platform';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const tenants = useTenantsAdmin();
const uiStore = useUiStore();

const createOpen = ref(false);
const saving = ref(false);
const createdTenant = ref<CreateTenantResult | null>(null);

onMounted(() => {
  void tenants.load();
});

function openCreate(): void {
  createdTenant.value = null;
  createOpen.value = true;
}

function closeCreate(): void {
  createOpen.value = false;
  createdTenant.value = null;
}

async function onCreate(request: CreateTenantRequest): Promise<void> {
  saving.value = true;
  try {
    const result = await tenants.create(request);
    if (result) {
      createdTenant.value = result;
      uiStore.addToast('Тенант создан', 'success');
    } else {
      uiStore.addToast(tenants.error.value ?? 'Не удалось создать тенант', 'danger');
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Tenants</h1>
      <AppButton
        label="+ Создать тенант"
        data-testid="tenant-create-open"
        @click="openCreate"
      />
    </header>

    <p
      v-if="tenants.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-tenants-error"
    >
      {{ tenants.error.value }}
    </p>

    <AppSkeleton v-if="tenants.loading.value && tenants.tenants.value.length === 0" :lines="3" />
    <TenantTable v-else :tenants="tenants.tenants.value" />

    <AppModal :open="createOpen" title="Новый тенант" @close="closeCreate">
      <TenantCreateForm
        v-if="!createdTenant"
        :saving="saving"
        @submit="onCreate"
        @cancel="closeCreate"
      />
      <div v-else class="flex flex-col gap-3" data-testid="tenant-create-success">
        <p class="text-sm text-ink-1">
          Тенант «{{ createdTenant.name }}» создан со статусом <strong>active</strong>
          (slug <code>{{ createdTenant.slug }}</code>, тариф {{ createdTenant.planId }}).
        </p>
        <div
          v-if="createdTenant.temporaryPassword"
          class="rounded-lg border border-line bg-surface-2 p-3 text-sm"
          data-testid="tenant-create-temporary-password"
        >
          <p class="text-xs text-ink-3">Временный пароль владельца — покажите его один раз:</p>
          <code class="break-all font-mono text-ink-1">{{ createdTenant.temporaryPassword }}</code>
        </div>
        <div class="flex justify-end">
          <AppButton label="Закрыть" data-testid="tenant-create-done" @click="closeCreate" />
        </div>
      </div>
    </AppModal>
  </div>
</template>