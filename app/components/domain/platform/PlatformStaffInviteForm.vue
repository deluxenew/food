<template>
  <form class="flex flex-col gap-4" data-testid="platform-invite-form" @submit.prevent="onSubmit">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppSelect
        v-model="tenantId"
        label="Тенант"
        :options="tenantOptions"
        placeholder="Выберите тенант"
        test-id="platform-invite-tenant"
      />
      <AppSelect v-model="role" label="Роль" :options="roleOptions" test-id="platform-invite-role" />
    </div>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="email" label="Email" type="email" placeholder="staff@shop.local" test-id="platform-invite-email" />
      <AppInput v-model="phone" label="Телефон" placeholder="+79000000000" test-id="platform-invite-phone" />
    </div>
    <p class="text-xs text-ink-3">Нужен email или телефон. Код инвайта одноразовый, действует 7 дней.</p>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="platform-invite-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        label="Пригласить"
        :loading="saving"
        :disabled="saving"
        data-testid="platform-invite-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="platform-invite-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { PlatformInviteRole, PlatformStaffInviteRequest } from '../../../types/domains/platform';
import type { TenantSummary } from '../../../types/domains/tenant';

const props = withDefaults(defineProps<{ tenants: TenantSummary[]; saving?: boolean }>(), { saving: false });

const emit = defineEmits<{
  submit: [request: PlatformStaffInviteRequest];
  cancel: [];
}>();

const tenantOptions = computed(() => props.tenants.map((tenant) => ({ value: tenant.id, label: tenant.name })));
const roleOptions: Array<{ value: string; label: string }> = [
  { value: 'MANAGER', label: 'Менеджер' },
  { value: 'STAFF', label: 'Сотрудник' },
  { value: 'COURIER', label: 'Курьер' },
];

/** Паритет backend staffInviteSchema.phone: 10–15 цифр, опциональный «+». */
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

const tenantId = ref('');
const role = ref<string>('STAFF');
const email = ref('');
const phone = ref('');
const validationError = ref<string | null>(null);

function onSubmit(): void {
  validationError.value = null;

  if (!tenantId.value) {
    validationError.value = 'Выберите тенант';
    return;
  }
  const trimmedEmail = email.value.trim();
  const trimmedPhone = phone.value.trim();
  if (!trimmedEmail && !trimmedPhone) {
    validationError.value = 'Нужен email или телефон';
    return;
  }
  if (trimmedEmail && (trimmedEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail))) {
    validationError.value = 'Email некорректен';
    return;
  }
  if (trimmedPhone && !PHONE_REGEX.test(trimmedPhone)) {
    validationError.value = 'Телефон некорректен';
    return;
  }

  const inviteRole: PlatformInviteRole = role.value === 'MANAGER' || role.value === 'COURIER' ? role.value : 'STAFF';

  emit('submit', {
    tenantId: tenantId.value,
    role: inviteRole,
    ...(trimmedEmail ? { email: trimmedEmail } : {}),
    ...(trimmedPhone ? { phone: trimmedPhone } : {}),
  });
}
</script>