<template>
  <form class="flex flex-col gap-4" data-testid="tenant-create-form" @submit.prevent="onSubmit">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <AppInput v-model="name" label="Название точки" required placeholder="Новая шаурма" test-id="tenant-create-name" />
      <div class="flex flex-col">
        <AppInput
          v-model="slug"
          label="Slug"
          required
          placeholder="new-shawarma"
          test-id="tenant-create-slug"
        />
        <span class="mt-1 text-xs text-ink-3">Латиница, цифры, дефис; 3–48 символов; без дефиса на краях</span>
      </div>
      <AppSelect v-model="plan" label="Тариф" :options="planOptions" test-id="tenant-create-plan" />
    </div>

    <fieldset class="flex flex-col gap-3 rounded-lg border border-line p-3" data-testid="tenant-create-owner-section">
      <legend class="px-1 text-sm font-medium text-ink-2">Владелец (опционально)</legend>
      <p class="text-xs text-ink-3">
        Без email владелец не создаётся: точка появится в списке, но войти в неё будет нельзя.
      </p>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <AppInput v-model="ownerName" label="Имя владельца" placeholder="Иван" test-id="tenant-create-owner-name" />
        <AppInput
          v-model="ownerEmail"
          label="Email владельца"
          type="email"
          placeholder="owner@shop.local"
          test-id="tenant-create-owner-email"
        />
        <AppInput
          v-model="ownerPassword"
          label="Пароль владельца"
          type="password"
          placeholder="Минимум 8 символов"
          test-id="tenant-create-owner-password"
        />
      </div>
      <p v-if="ownerEmail && !ownerPassword" class="text-xs text-ink-3" data-testid="tenant-create-owner-password-hint">
        Пароль не задан — платформа сгенерирует временный пароль и покажет его после создания.
      </p>
    </fieldset>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="tenant-create-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        label="Создать тенант"
        :loading="saving"
        :disabled="saving"
        data-testid="tenant-create-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="tenant-create-form-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { CreateTenantRequest, TenantPlanId } from '../../../types/domains/platform';

withDefaults(defineProps<{ saving?: boolean }>(), { saving: false });

const emit = defineEmits<{
  submit: [request: CreateTenantRequest];
  cancel: [];
}>();

/** Backend-regex createTenantSchema.slug: 3–48 символов, латиница/цифры/дефис. */
const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;
/** Базовая проверка email на клиенте; строгая — zod-схема backend. */
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TENANT_PLANS = ['FREE', 'BASIC', 'BUSINESS', 'PREMIUM'] as const;

/** Цены — backend PLAN_PRICES (tenants.service.ts): FREE 0, BASIC 990, BUSINESS 2490, PREMIUM 4990 ₽. */
const planOptions: Array<{ value: string; label: string }> = [
  { value: 'FREE', label: 'FREE — 0 ₽/мес' },
  { value: 'BASIC', label: 'BASIC — 990 ₽/мес' },
  { value: 'BUSINESS', label: 'BUSINESS — 2 490 ₽/мес' },
  { value: 'PREMIUM', label: 'PREMIUM — 4 990 ₽/мес' },
];

const name = ref('');
const slug = ref('');
const plan = ref<string>('FREE');
const ownerName = ref('');
const ownerEmail = ref('');
const ownerPassword = ref('');
const validationError = ref<string | null>(null);

function onSubmit(): void {
  validationError.value = null;
  const trimmedName = name.value.trim();
  const trimmedSlug = slug.value.trim();

  if (!trimmedName) {
    validationError.value = 'Укажите название точки';
    return;
  }
  if (trimmedName.length > 200) {
    validationError.value = 'Название — не длиннее 200 символов';
    return;
  }
  if (!SLUG_REGEX.test(trimmedSlug)) {
    validationError.value = 'Слаг: латиница, цифры, дефис (3–48 символов), без дефиса на краях';
    return;
  }

  const trimmedOwnerName = ownerName.value.trim();
  const trimmedOwnerEmail = ownerEmail.value.trim();
  const trimmedOwnerPassword = ownerPassword.value;

  // Имя/пароль без email backend проигнорирует молча — не допускаем тихую потерю.
  if ((trimmedOwnerName || trimmedOwnerPassword) && !trimmedOwnerEmail) {
    validationError.value = 'Имя и пароль владельца применимы только вместе с email владельца';
    return;
  }
  if (trimmedOwnerEmail && !EMAIL_REGEX.test(trimmedOwnerEmail)) {
    validationError.value = 'Email владельца некорректен';
    return;
  }
  if (trimmedOwnerPassword && trimmedOwnerPassword.length < 8) {
    validationError.value = 'Пароль владельца — минимум 8 символов';
    return;
  }

  const planId: TenantPlanId = TENANT_PLANS.find((candidate) => candidate === plan.value) ?? 'FREE';

  emit('submit', {
    name: trimmedName,
    slug: trimmedSlug,
    plan: planId,
    // Владелец отправляется только с email (backend иначе игнорирует поля).
    ...(trimmedOwnerEmail
      ? {
          ownerEmail: trimmedOwnerEmail,
          ...(trimmedOwnerName ? { ownerName: trimmedOwnerName } : {}),
          ...(trimmedOwnerPassword ? { ownerPassword: trimmedOwnerPassword } : {}),
        }
      : {}),
  });
}
</script>