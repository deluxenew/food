<template>
  <form class="flex flex-col gap-4" data-testid="platform-owner-form" @submit.prevent="onSubmit">
    <AppSelect
      v-model="tenantId"
      label="Тенант"
      :options="tenantOptions"
      placeholder="Выберите тенант"
      test-id="platform-owner-tenant"
    />
    <p class="text-xs text-ink-3">
      Владелец создаётся для точки без активного владельца; у точки с владельцем backend вернёт 409.
    </p>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="name" label="Имя" required placeholder="Иван" test-id="platform-owner-name" />
      <AppInput
        v-model="email"
        label="Email"
        type="email"
        required
        placeholder="owner@shop.local"
        test-id="platform-owner-email"
      />
      <AppInput
        v-model="password"
        label="Пароль (опционально)"
        type="password"
        placeholder="Минимум 8 символов"
        test-id="platform-owner-password"
      />
    </div>
    <p v-if="email && !password" class="text-xs text-ink-3" data-testid="platform-owner-password-hint">
      Пароль не задан — платформа сгенерирует временный пароль и покажет его после создания.
    </p>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="platform-owner-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        label="Создать владельца"
        :loading="saving"
        :disabled="saving"
        data-testid="platform-owner-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="platform-owner-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { CreateOwnerRequest } from '../../../types/domains/platform';
import type { TenantSummary } from '../../../types/domains/tenant';

const props = withDefaults(defineProps<{ tenants: TenantSummary[]; saving?: boolean }>(), { saving: false });

const emit = defineEmits<{
  submit: [payload: { tenantId: string; request: CreateOwnerRequest }];
  cancel: [];
}>();

const tenantOptions = computed(() => props.tenants.map((tenant) => ({ value: tenant.id, label: tenant.name })));

const tenantId = ref('');
const name = ref('');
const email = ref('');
const password = ref('');
const validationError = ref<string | null>(null);

// Паритет backend platformOwnerSchema: name 1–200, email ≤200, password ≥8 (опц.).
function onSubmit(): void {
  validationError.value = null;

  if (!tenantId.value) {
    validationError.value = 'Выберите тенант';
    return;
  }
  const trimmedName = name.value.trim();
  if (!trimmedName) {
    validationError.value = 'Укажите имя';
    return;
  }
  if (trimmedName.length > 200) {
    validationError.value = 'Имя — не длиннее 200 символов';
    return;
  }
  const trimmedEmail = email.value.trim();
  if (!trimmedEmail) {
    validationError.value = 'Укажите email';
    return;
  }
  if (trimmedEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    validationError.value = 'Email некорректен';
    return;
  }
  if (password.value && password.value.length < 8) {
    validationError.value = 'Пароль — минимум 8 символов';
    return;
  }

  emit('submit', {
    tenantId: tenantId.value,
    request: {
      name: trimmedName,
      email: trimmedEmail,
      ...(password.value ? { password: password.value } : {}),
    },
  });
}
</script>