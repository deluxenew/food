<script setup lang="ts">
/**
 * F-SA7: платформенные кампании (mock-паритет B-SA4) — создание/пауза/удаление
 * + CTR-колонка. CTR и счётчики — из агрегата GET /platform/ads/stats (real) /
 * по кампаниям (mock); при незагруженной статистике — фолбэк на значения кампании.
 */
import { useAdCampaigns } from '../../../composables/domain/ads/useAdCampaigns';
import { useUiStore } from '../../../stores/ui';
import { formatDateTime } from '../../../utils/dates';
import { isRequired } from '../../../utils/validators';
import type { BadgeTone, TableColumn } from '../../../types/common';
import type { AdCampaign, CampaignPlacement, CampaignStatus, CampaignType } from '../../../types/domains/ads';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const STATUS_META: Record<CampaignStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Черновик', tone: 'neutral' },
  scheduled: { label: 'Запланирована', tone: 'info' },
  active: { label: 'Активна', tone: 'success' },
  paused: { label: 'Пауза', tone: 'warning' },
  completed: { label: 'Завершена', tone: 'neutral' },
};

/** Опции формы создания — паритет enum'ов campaignCreateSchema backend. */
const TYPE_OPTIONS = [
  { value: 'BANNER', label: 'Баннер' },
  { value: 'POPUP', label: 'Попап' },
  { value: 'PUSH', label: 'Пуш' },
];

const PLACEMENT_OPTIONS = [
  { value: 'MENU_BOTTOM', label: 'Низ меню' },
  { value: 'CART', label: 'Корзина' },
  { value: 'ORDER_STATUS', label: 'Статус заказа' },
  { value: 'PROMO_PAGE', label: 'Промо-страница' },
];

const campaigns = useAdCampaigns({ scope: 'platform' });
const uiStore = useUiStore();

const columns: TableColumn[] = [
  { key: 'title', label: 'Креатив' },
  { key: 'slot', label: 'Слот' },
  { key: 'status', label: 'Статус' },
  { key: 'impressions', label: 'Показы' },
  { key: 'clicks', label: 'Клики' },
  { key: 'ctr', label: 'CTR' },
  { key: 'period', label: 'Период' },
  { key: 'actions', label: 'Действия' },
];

onMounted(() => {
  void campaigns.load();
  void campaigns.loadStats();
});

/** Агрегат статистики по campaignId (real: GET /platform/ads/stats; mock: по кампаниям). */
const statsByCampaign = computed(() => new Map(campaigns.campaignStats.value.map((row) => [row.campaignId, row])));

const rows = computed<Array<Record<string, unknown>>>(() =>
  campaigns.campaigns.value.map((campaign) => {
    const stat = statsByCampaign.value.get(campaign.id);
    return {
      id: campaign.id,
      title: campaign.creative.title,
      slot: campaign.slot,
      campaign,
      impressions: stat?.impressions ?? campaign.impressions,
      clicks: stat?.clicks ?? campaign.clicks,
      ctr: `${stat?.ctr ?? campaigns.ctrOf(campaign.id)}%`,
      period: `${formatDateTime(campaign.startsAt)} — ${formatDateTime(campaign.endsAt)}`,
    };
  }),
);

function campaignOf(row: Record<string, unknown>): AdCampaign {
  return row['campaign'] as AdCampaign;
}

/* ---------------------------- создание кампании ---------------------------- */

const createOpen = ref(false);
const creating = ref(false);
const name = ref('');
const type = ref('BANNER');
const placement = ref('MENU_BOTTOM');
const nameError = ref<string | null>(null);

function openCreate(): void {
  name.value = '';
  type.value = 'BANNER';
  placement.value = 'MENU_BOTTOM';
  nameError.value = null;
  createOpen.value = true;
}

async function onCreate(): Promise<void> {
  const trimmed = name.value.trim();
  if (!isRequired(trimmed) || trimmed.length > 200) {
    nameError.value = 'Название кампании: от 1 до 200 символов';
    return;
  }
  creating.value = true;
  try {
    const created = await campaigns.createCampaign({
      name: trimmed,
      type: type.value as CampaignType,
      placement: placement.value as CampaignPlacement,
    });
    if (created) {
      uiStore.addToast('Кампания создана', 'success');
      createOpen.value = false;
    } else {
      uiStore.addToast(campaigns.error.value ?? 'Не удалось создать кампанию', 'danger');
    }
  } finally {
    creating.value = false;
  }
}

/* --------------------------- пауза и удаление --------------------------- */

const busy = ref(false);
const deleteTarget = ref<AdCampaign | null>(null);

async function onToggleActive(campaign: AdCampaign): Promise<void> {
  busy.value = true;
  try {
    const updated = await campaigns.setCampaignActive(campaign.id, campaign.status !== 'active');
    if (updated) {
      uiStore.addToast(updated.status === 'active' ? 'Кампания возобновлена' : 'Кампания на паузе', 'success');
    } else {
      uiStore.addToast(campaigns.error.value ?? 'Не удалось изменить статус кампании', 'danger');
    }
  } finally {
    busy.value = false;
  }
}

async function onDeleteConfirm(): Promise<void> {
  const target = deleteTarget.value;
  if (!target) return;
  busy.value = true;
  try {
    const deleted = await campaigns.deleteCampaign(target.id);
    if (deleted) {
      uiStore.addToast('Кампания удалена', 'success');
    } else {
      uiStore.addToast(campaigns.error.value ?? 'Не удалось удалить кампанию', 'danger');
    }
  } finally {
    busy.value = false;
    deleteTarget.value = null;
  }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <header class="flex items-center justify-between gap-3">
      <h1 class="text-xl font-semibold text-ink-1">Платформенная реклама</h1>
      <AppButton label="Создать кампанию" data-testid="platform-campaign-create" @click="openCreate" />
    </header>

    <p
      v-if="campaigns.error.value"
      class="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger"
      data-testid="platform-campaigns-error"
    >
      {{ campaigns.error.value }}
    </p>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="platform-campaigns-table">
      <template #cell-status="{ row }">
        <AppBadge
          :label="STATUS_META[campaignOf(row).status].label"
          :tone="STATUS_META[campaignOf(row).status].tone"
        />
      </template>
      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-2">
          <AppButton
            v-if="campaignOf(row).status === 'active'"
            variant="secondary"
            size="sm"
            label="Пауза"
            :disabled="busy"
            :data-testid="`platform-campaign-pause-${row['id']}`"
            @click="onToggleActive(campaignOf(row))"
          />
          <AppButton
            v-else-if="campaignOf(row).status === 'paused'"
            variant="secondary"
            size="sm"
            label="Возобновить"
            :disabled="busy"
            :data-testid="`platform-campaign-resume-${row['id']}`"
            @click="onToggleActive(campaignOf(row))"
          />
          <AppButton
            variant="danger"
            size="sm"
            label="Удалить"
            :disabled="busy"
            :data-testid="`platform-campaign-delete-${row['id']}`"
            @click="deleteTarget = campaignOf(row)"
          />
        </div>
      </template>
    </AppTable>

    <AppModal :open="createOpen" title="Новая кампания" @close="createOpen = false">
      <form class="flex flex-col gap-4" data-testid="platform-campaign-form" @submit.prevent="onCreate">
        <AppInput
          v-model="name"
          label="Название"
          required
          placeholder="Например: Скидка недели"
          :error="nameError ?? undefined"
          test-id="platform-campaign-name"
        />
        <AppSelect v-model="type" label="Тип" :options="TYPE_OPTIONS" test-id="platform-campaign-type" />
        <AppSelect v-model="placement" label="Плейсмент" :options="PLACEMENT_OPTIONS" test-id="platform-campaign-placement" />
        <div class="flex items-center justify-end gap-2">
          <AppButton variant="ghost" label="Отмена" @click="createOpen = false" />
          <AppButton type="submit" label="Создать" :loading="creating" data-testid="platform-campaign-submit" />
        </div>
      </form>
    </AppModal>

    <ConfirmDelete
      :open="deleteTarget !== null"
      title="Удалить кампанию?"
      :description="
        deleteTarget
          ? `Кампания «${deleteTarget.creative.title}» и её показы/клики будут удалены безвозвратно.`
          : undefined
      "
      :loading="busy"
      @cancel="deleteTarget = null"
      @confirm="onDeleteConfirm"
    />
  </div>
</template>