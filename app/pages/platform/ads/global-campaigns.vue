<script setup lang="ts">
import { useAdCampaigns } from '../../../composables/domain/ads/useAdCampaigns';
import { formatDateTime } from '../../../utils/dates';
import type { BadgeTone, TableColumn } from '../../../types/common';
import type { AdCampaign, CampaignStatus } from '../../../types/domains/ads';

definePageMeta({ layout: 'platform', middleware: ['rbac'], rbac: ['platform_admin'] });

const STATUS_META: Record<CampaignStatus, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Черновик', tone: 'neutral' },
  scheduled: { label: 'Запланирована', tone: 'info' },
  active: { label: 'Активна', tone: 'success' },
  paused: { label: 'Пауза', tone: 'warning' },
  completed: { label: 'Завершена', tone: 'neutral' },
};

const campaigns = useAdCampaigns({ scope: 'platform' });

const columns: TableColumn[] = [
  { key: 'title', label: 'Креатив' },
  { key: 'slot', label: 'Слот' },
  { key: 'status', label: 'Статус' },
  { key: 'impressions', label: 'Показы' },
  { key: 'clicks', label: 'Клики' },
  { key: 'period', label: 'Период' },
];

onMounted(() => {
  void campaigns.load();
});

const rows = computed<Array<Record<string, unknown>>>(() =>
  campaigns.campaigns.value.map((campaign) => ({
    id: campaign.id,
    title: campaign.creative.title,
    slot: campaign.slot,
    campaign,
    impressions: campaign.impressions,
    clicks: campaign.clicks,
    period: `${formatDateTime(campaign.startsAt)} — ${formatDateTime(campaign.endsAt)}`,
  })),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold text-ink-1">Платформенная реклама</h1>

    <AppTable :columns="columns" :rows="rows" row-key="id" data-testid="platform-campaigns-table">
      <template #cell-status="{ row }">
        <AppBadge
          :label="STATUS_META[(row['campaign'] as AdCampaign).status].label"
          :tone="STATUS_META[(row['campaign'] as AdCampaign).status].tone"
        />
      </template>
    </AppTable>
  </div>
</template>