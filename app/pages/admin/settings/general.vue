<script setup lang="ts">
/**
 * P3-3: редактируемые настройки тенанта — брендинг, часы работы,
 * зоны доставки и контакты. Сохранение через tenantsApi.updateSettings
 * (mock-мутация репозитория; real-режим — TODO PATCH /tenant/settings).
 */
import { useTenantStore } from '../../../stores/tenant';
import { useAuthStore } from '../../../stores/auth';
import { useUiStore } from '../../../stores/ui';
import { tenantsApi } from '../../../services/api/endpoints/tenants';
import { hasPermission } from '../../../utils/permissions';
import {
  DAY_SHORT_LABELS,
  emptySettingsForm,
  isValidHexColor,
  settingsFormFromTenant,
  settingsPatchFromForm,
  validateSettingsForm,
  type SettingsFormState,
} from '../../../utils/tenant-settings';
import { DAY_KEYS } from '../../../utils/dates';
import { safeUUID } from '../../../utils/uuid';
import TelegramLinkBlock from '../../../components/domain/auth/TelegramLinkBlock.vue';

definePageMeta({ layout: 'admin', middleware: ['rbac'], rbac: ['tenant_owner', 'tenant_manager'] });

const tenantStore = useTenantStore();
const authStore = useAuthStore();
const uiStore = useUiStore();
authStore.hydrate();

const tenant = computed(() => tenantStore.current);
const tenantSlug = computed(() => tenantStore.slug);

/**
 * N7: редактирование настроек — только tenant:settings (tenant_owner).
 * tenant_manager видит страницу в read-only: controls отключены нативно
 * через fieldset[disabled], onSave защищён guard'ом (двойной рубеж).
 */
const canEdit = computed(() => hasPermission(authStore.role, 'tenant:settings'));

/** До гидрации кнопка disabled — нативная отправка формы заблокирована (P1-5). */
const hydrated = ref(false);
onMounted(() => {
  hydrated.value = true;
});

const saving = ref(false);
const saveError = ref<string | null>(null);
const saveSuccess = ref(false);
const fieldErrors = ref<Record<string, string>>({});

const form = reactive<SettingsFormState>(emptySettingsForm());

/**
 * Строки часов для шаблона: день + метка + гарантия наличия записи
 * (index-доступ к Record под strict может дать undefined).
 */
const hoursRows = computed(() =>
  DAY_KEYS.map((day) => ({
    day,
    label: DAY_SHORT_LABELS[day],
    hours: form.hours[day] ?? { open: true, opensAt: '10:00', closesAt: '22:00' },
  })),
);

/**
 * Live-валидация HEX-цветов: ошибка показывается сразу при вводе, а не только
 * после «Сохранить» (UX: пользователь видит проблему до отправки формы).
 */
watch(
  () => [form.primaryColor, form.accentColor] as const,
  ([primary, accent]) => {
    const next: Record<string, string> = { ...fieldErrors.value };
    if (primary.trim() && !isValidHexColor(primary.trim())) next['primaryColor'] = 'HEX-цвет, например #c2703d';
    else delete next['primaryColor'];
    if (accent.trim() && !isValidHexColor(accent.trim())) next['accentColor'] = 'HEX-цвет, например #f4b04a';
    else delete next['accentColor'];
    fieldErrors.value = next;
  },
);

// Форма инициализуется данными тенанта (store грузит SSR-middleware'ом).
watch(
  tenant,
  (value) => {
    if (!value) return;
    Object.assign(form, settingsFormFromTenant(value));
    fieldErrors.value = {};
    // Оба баннера сбрасываются при перезагрузке тенанта: иначе stale-успех/
    // stale-ошибка живут над новой формой.
    saveSuccess.value = false;
    saveError.value = null;
  },
  { immediate: true },
);

function addZone(): void {
  form.zones.push({ id: safeUUID(), name: '', deliveryFeeRub: '0', minOrderRub: '0', estimatedMinutes: '30' });
}

function removeZone(index: number): void {
  form.zones.splice(index, 1);
}

async function onSave(): Promise<void> {
  // N7 guard: UI-блокировка fieldset обходима через devtools — API-вызов
  // без права tenant:settings не допускаем даже на этом рубеже.
  if (!canEdit.value) {
    saveError.value = 'Настройки доступны только для чтения (роль без tenant:settings)';
    return;
  }
  const slug = tenantSlug.value;
  if (!slug) {
    saveError.value = 'Тенант не выбран';
    return;
  }
  const errors = validateSettingsForm(form);
  fieldErrors.value = errors;
  if (Object.keys(errors).length > 0) {
    // Успех предыдущего сохранения сбрасываем: иначе stale-успех-баннер
    // сосуществует с ошибкой валидации (e2e admin-settings).
    saveSuccess.value = false;
    saveError.value = 'Проверьте настройки: есть ошибки в форме';
    return;
  }

  saving.value = true;
  saveError.value = null;
  saveSuccess.value = false;
  try {
    await tenantsApi.updateSettings(slug, settingsPatchFromForm(form));
    // Перезагружаем тенант в store — branding применяется по всему сайту.
    await tenantStore.loadBySlug(slug);
    saveSuccess.value = true;
    uiStore.addToast('Настройки сохранены', 'success');
  } catch (error) {
    saveError.value = error instanceof Error && error.message ? error.message : 'Не удалось сохранить настройки';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Настройки тенанта</h1>

    <p v-if="!tenant" class="text-sm text-ink-3">Загрузка тенанта…</p>

    <!-- N7: read-only-баннер для роли без tenant:settings (tenant_manager). -->
    <p
      v-if="tenant && !canEdit"
      class="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-2"
      data-testid="settings-readonly"
    >
      Режим только для чтения: настройки редактирует владелец тенанта.
    </p>

    <fieldset v-if="tenant" :disabled="!canEdit" class="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
      <!-- ============================ Брендинг ============================ -->
      <section class="card flex flex-col gap-3 p-4" data-testid="settings-branding">
        <h2 class="text-sm font-semibold text-ink-1">Брендинг</h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <AppInput v-model="form.logoUrl" label="URL логотипа" placeholder="https://…/logo.svg" data-testid="settings-logo" />
          <AppInput v-model="form.heroImageUrl" label="URL hero-изображения" placeholder="https://…/hero.jpg" data-testid="settings-hero" />
          <label class="flex flex-col gap-1 text-sm">
            <span class="font-medium text-ink-2">Основной цвет</span>
            <span class="flex items-center gap-2">
              <span class="h-8 w-8 shrink-0 rounded-lg border border-line" :style="{ backgroundColor: isValidHexColor(form.primaryColor) ? form.primaryColor : 'transparent' }" />
              <AppInput v-model="form.primaryColor" placeholder="#c2703d" data-testid="settings-primary" :error="fieldErrors['primaryColor']" />
            </span>
          </label>
          <label class="flex flex-col gap-1 text-sm">
            <span class="font-medium text-ink-2">Акцентный цвет</span>
            <span class="flex items-center gap-2">
              <span class="h-8 w-8 shrink-0 rounded-lg border border-line" :style="{ backgroundColor: isValidHexColor(form.accentColor) ? form.accentColor : 'transparent' }" />
              <AppInput v-model="form.accentColor" placeholder="#f4b04a" data-testid="settings-accent" :error="fieldErrors['accentColor']" />
            </span>
          </label>
          <AppSelect
            v-model="form.themeMode"
            label="Тема по умолчанию"
            :options="[
              { value: 'light', label: 'Светлая' },
              { value: 'dark', label: 'Тёмная' },
            ]"
            data-testid="settings-theme"
          />
        </div>
      </section>

      <!-- ========================= Часы работы ========================= -->
      <section class="card flex flex-col gap-3 p-4" data-testid="settings-hours">
        <h2 class="text-sm font-semibold text-ink-1">Часы работы</h2>
        <div v-for="row in hoursRows" :key="row.day" class="flex flex-wrap items-center gap-3 text-sm">
          <label class="flex w-28 items-center gap-2">
            <input v-model="row.hours.open" type="checkbox" :data-testid="`settings-day-${row.day}`" />
            <span class="font-medium text-ink-2">{{ row.label }}</span>
          </label>
          <template v-if="row.hours.open">
            <AppInput v-model="row.hours.opensAt" type="time" :data-testid="`settings-${row.day}-opens`" :error="fieldErrors[`hours.${row.day}.opensAt`]" />
            <span class="text-ink-3">—</span>
            <AppInput v-model="row.hours.closesAt" type="time" :data-testid="`settings-${row.day}-closes`" :error="fieldErrors[`hours.${row.day}.closesAt`]" />
          </template>
          <span v-else class="text-xs text-ink-3">выходной</span>
        </div>
      </section>

      <!-- ======================= Зоны доставки ======================= -->
      <section class="card flex flex-col gap-3 p-4" data-testid="settings-zones">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-semibold text-ink-1">Зоны доставки</h2>
          <AppButton size="sm" data-testid="settings-add-zone" @click="addZone">Добавить зону</AppButton>
        </div>

        <p v-if="!form.zones.length" class="text-sm text-ink-3">Зон нет — доставка не доступна.</p>

        <div
          v-for="(zone, index) in form.zones"
          :key="zone.id"
          class="flex flex-col gap-2 rounded-lg border border-line p-3"
          :data-testid="`settings-zone-${index}`"
        >
          <div class="flex items-center gap-2">
            <AppInput v-model="zone.name" label="Название" :data-testid="`settings-zone-name-${index}`" :error="fieldErrors[`zones.${index}.name`]" />
            <AppButton size="sm" variant="ghost" :data-testid="`settings-zone-remove-${index}`" @click="removeZone(index)">Удалить</AppButton>
          </div>
          <div class="grid gap-3 sm:grid-cols-3">
            <AppInput v-model="zone.deliveryFeeRub" label="Доставка, ₽" :data-testid="`settings-zone-fee-${index}`" :error="fieldErrors[`zones.${index}.deliveryFee`]" />
            <AppInput v-model="zone.minOrderRub" label="Мин. заказ, ₽" :data-testid="`settings-zone-min-${index}`" :error="fieldErrors[`zones.${index}.minOrder`]" />
            <AppInput v-model="zone.estimatedMinutes" label="Минут" :data-testid="`settings-zone-minutes-${index}`" :error="fieldErrors[`zones.${index}.minutes`]" />
          </div>
        </div>
      </section>

      <!-- ========================= Контакты ========================= -->
      <section class="card flex flex-col gap-3 p-4" data-testid="settings-contacts">
        <h2 class="text-sm font-semibold text-ink-1">Контакты</h2>
        <AppInput v-model="form.pickupAddress" label="Адрес самовывоза" data-testid="settings-pickup" />
        <AppInput v-model="form.supportEmail" label="Email поддержки" data-testid="settings-support" />
      </section>

      <!-- =========================== Сохранение =========================== -->
      <div class="flex items-center gap-3">
        <AppButton :loading="saving" :disabled="!hydrated || saving" data-testid="settings-save" @click="onSave">
          Сохранить настройки
        </AppButton>
        <span v-if="saveSuccess" class="text-sm text-success" data-testid="settings-success">Настройки сохранены</span>
        <span v-if="saveError" class="text-sm text-danger" data-testid="settings-error">{{ saveError }}</span>
      </div>
    </fieldset>

    <!-- R1.2c: привязка Telegram ВЛАДЕЛЬЦА (вне fieldset: это личный аккаунт, не настройка точки). -->
    <section class="card flex flex-col gap-3 p-4" data-testid="settings-telegram">
      <h2 class="text-sm font-semibold text-ink-1">Telegram для уведомлений о заказах</h2>
      <TelegramLinkBlock />
    </section>
  </div>
</template>