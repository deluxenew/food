<template>
  <form class="flex flex-col gap-4" data-testid="platform-setting-editor" @submit.prevent="onSubmit">
    <p class="text-xs text-ink-3" data-testid="platform-setting-editor-key">
      Ключ: <code>{{ setting.key }}</code>
      <template v-if="!isKnownKey"> — ключ вне реестра: значение проверяет backend (PATCH вернёт 422).</template>
    </p>

    <!-- billing.currency: ISO-4217, три заглавные буквы -->
    <AppInput
      v-if="setting.key === 'billing.currency'"
      v-model="currency"
      label="Валюта (ISO-4217)"
      required
      placeholder="RUB"
      test-id="platform-setting-currency"
    />

    <!-- billing.plans: полный map цен тарифов (копейки/месяц) -->
    <div v-else-if="setting.key === 'billing.plans'" class="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="platform-setting-plans">
      <AppInput
        v-for="plan in PLAN_KEYS"
        :key="plan"
        v-model="planPrices[plan]"
        :label="PLAN_LABELS[plan]"
        type="number"
        min="0"
        step="1"
        required
        :test-id="`platform-setting-plan-${plan}`"
      />
      <p class="text-xs text-ink-3 sm:col-span-2">Цены — целые копейки в месяц (например 99000 = 990.00 ₽).</p>
    </div>

    <!-- feature_flags: JSON-редактор {имя: boolean} -->
    <label v-else-if="setting.key === 'feature_flags'" class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Фича-флаги (JSON: {"имя": true/false})</span>
      <textarea
        v-model="flagsJson"
        rows="5"
        required
        data-testid="platform-setting-flags-json"
        class="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink-1 outline-none focus:border-brand"
      />
    </label>

    <!-- Ключ вне реестра: универсальный JSON-редактор (валидация на backend) -->
    <label v-else class="flex flex-col gap-1 text-sm">
      <span class="font-medium text-ink-2">Значение (JSON)</span>
      <textarea
        v-model="rawJson"
        rows="5"
        required
        data-testid="platform-setting-raw-json"
        class="rounded-lg border border-line bg-surface px-3 py-2 font-mono text-ink-1 outline-none focus:border-brand"
      />
    </label>

    <div class="flex items-center gap-3 sm:justify-end">
      <AppButton variant="ghost" label="Отмена" data-testid="platform-setting-cancel" @click="emit('cancel')" />
      <AppButton
        type="submit"
        label="Сохранить"
        :loading="saving"
        :disabled="saving"
        data-testid="platform-setting-submit"
      />
    </div>

    <p v-if="validationError" class="text-sm text-danger" data-testid="platform-setting-editor-error">
      {{ validationError }}
    </p>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import type { PlatformSettingRow } from '../../../types/domains/platform';

/** Ключи реестра SETTING_VALUE_SCHEMAS backend — типизированные контролы. */
const KNOWN_KEYS = ['billing.currency', 'billing.plans', 'feature_flags'] as const;

const PLAN_KEYS = ['FREE', 'BASIC', 'BUSINESS', 'PREMIUM'] as const;
const PLAN_LABELS: Record<(typeof PLAN_KEYS)[number], string> = {
  FREE: 'FREE (копейки/мес)',
  BASIC: 'BASIC (копейки/мес)',
  BUSINESS: 'BUSINESS (копейки/мес)',
  PREMIUM: 'PREMIUM (копейки/мес)',
};

const props = withDefaults(defineProps<{ setting: PlatformSettingRow; saving?: boolean }>(), { saving: false });

const emit = defineEmits<{
  submit: [value: unknown];
  cancel: [];
}>();

const isKnownKey = computed(() => (KNOWN_KEYS as readonly string[]).includes(props.setting.key));

const currency = ref(typeof props.setting.value === 'string' ? props.setting.value : '');

const planPrices = ref<Record<(typeof PLAN_KEYS)[number], string>>({ FREE: '', BASIC: '', BUSINESS: '', PREMIUM: '' });
if (props.setting.key === 'billing.plans' && typeof props.setting.value === 'object' && props.setting.value !== null) {
  const record = props.setting.value as Record<string, unknown>;
  for (const plan of PLAN_KEYS) {
    if (typeof record[plan] === 'number') planPrices.value[plan] = String(record[plan]);
  }
}

const flagsJson = ref(
  props.setting.key === 'feature_flags' ? JSON.stringify(props.setting.value ?? {}, null, 2) : '',
);
const rawJson = ref(isKnownKey.value ? '' : JSON.stringify(props.setting.value ?? null, null, 2));

const validationError = ref<string | null>(null);

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Клиент-валидация по ключу — паритет zod-реестра backend (dto/platform-settings.dto.ts). */
function onSubmit(): void {
  validationError.value = null;

  if (props.setting.key === 'billing.currency') {
    const trimmed = currency.value.trim();
    if (!/^[A-Z]{3}$/.test(trimmed)) {
      validationError.value = 'Валюта: три заглавные буквы ISO-4217 (например RUB)';
      return;
    }
    emit('submit', trimmed);
    return;
  }

  if (props.setting.key === 'billing.plans') {
    const result: Record<string, number> = {};
    for (const plan of PLAN_KEYS) {
      const raw = planPrices.value[plan].trim();
      const price = Number(raw);
      if (raw === '' || !Number.isInteger(price) || price < 0) {
        validationError.value = 'Цены тарифов: целые копейки ≥ 0 для всех четырёх тарифов';
        return;
      }
      result[plan] = price;
    }
    emit('submit', result);
    return;
  }

  if (props.setting.key === 'feature_flags') {
    const record = parseJsonObject(flagsJson.value);
    if (!record) {
      validationError.value = 'Фича-флаги: некорректный JSON-объект';
      return;
    }
    for (const [name, value] of Object.entries(record)) {
      if (typeof value !== 'boolean') {
        validationError.value = `Фича-флаги: «${name}» — только true/false`;
        return;
      }
    }
    emit('submit', record);
    return;
  }

  // Ключ вне реестра — JSON-объект/значение как есть; тип проверит backend.
  const record = parseJsonObject(rawJson.value);
  if (!record) {
    validationError.value = 'Значение: некорректный JSON-объект';
    return;
  }
  emit('submit', record);
}
</script>