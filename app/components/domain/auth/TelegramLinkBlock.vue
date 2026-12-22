<template>
  <div data-testid="telegram-block">
    <p class="text-sm text-ink-2">
      <span class="font-medium text-ink-1">Telegram:</span>
      <span data-testid="telegram-status">
        {{ linked === null ? 'загрузка…' : linked ? 'привязан — уведомления о заказах будут приходить в Telegram' : 'не привязан' }}
      </span>
    </p>
    <p v-if="error" class="mt-2 text-sm text-danger" data-testid="telegram-error">{{ error }}</p>

    <div v-if="!linked" class="mt-3">
      <AppButton type="button" size="sm" :loading="busy" data-testid="telegram-link" @click="onCreateLink">
        Получить ссылку привязки
      </AppButton>
      <div v-if="linkUrl" class="mt-3 flex flex-col items-start gap-2">
        <a :href="linkUrl" target="_blank" rel="noopener noreferrer" class="break-all text-sm text-brand" data-testid="telegram-link-url">
          {{ linkUrl }}
        </a>
        <img v-if="qrSrc" :src="qrSrc" alt="QR-код ссылки привязки Telegram" width="180" height="180" data-testid="telegram-qr" />
        <p class="text-xs text-ink-3">Откройте ссылку или отсканируйте QR — бот привяжет этот аккаунт.</p>
        <AppButton
          v-if="mockMode"
          type="button"
          size="sm"
          variant="ghost"
          data-testid="telegram-simulate"
          @click="onSimulate"
        >
          Сымитировать переход в бота (mock)
        </AppButton>
      </div>
    </div>

    <AppButton v-else type="button" size="sm" variant="ghost" data-testid="telegram-unlink" @click="onUnlink">
      Отвязать Telegram
    </AppButton>
  </div>
</template>

<script setup lang="ts">
/**
 * R1.2c: блок привязки Telegram (профиль клиента и настройки тенанта).
 * Ссылка — подписанная backend-ссылка t.me; QR генерируется локально (qrcode),
 * в сеть за QR не ходим. В mock-режиме есть кнопка симуляции /start бота.
 */
import { onMounted, ref, watch } from 'vue';
import { useAuthStore } from '../../../stores/auth';
import { isMockMode } from '../../../services/mock/mockMode';

const auth = useAuthStore();
const mockMode = isMockMode();

const linked = ref<boolean | null>(null);
const linkUrl = ref<string | null>(null);
const linkToken = ref<string | null>(null);
const qrSrc = ref<string | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);

watch(linkUrl, async (url) => {
  qrSrc.value = null;
  if (!url || !import.meta.client) return;
  try {
    const QRCode = (await import('qrcode')).default;
    qrSrc.value = await QRCode.toDataURL(url, { width: 180, margin: 1 });
  } catch {
    qrSrc.value = null; // ссылка текстом остаётся доступной
  }
});

async function refreshStatus(): Promise<void> {
  const status = await auth.telegramStatus();
  linked.value = status.linked;
}

onMounted(async () => {
  try {
    await refreshStatus();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось проверить привязку Telegram';
  }
});

async function onCreateLink(): Promise<void> {
  error.value = null;
  busy.value = true;
  try {
    const result = await auth.telegramLink();
    linkUrl.value = result.url;
    linkToken.value = result.linkToken;
    if (!result.url) error.value = 'Бот не настроен: ссылка недоступна (url пуст).';
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось получить ссылку привязки';
  } finally {
    busy.value = false;
  }
}

async function onSimulate(): Promise<void> {
  if (!linkToken.value) return;
  error.value = null;
  busy.value = true;
  try {
    const status = await auth.telegramSimulateStart(linkToken.value);
    linked.value = status.linked;
    linkUrl.value = null;
    linkToken.value = null;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось привязать Telegram';
  } finally {
    busy.value = false;
  }
}

async function onUnlink(): Promise<void> {
  error.value = null;
  busy.value = true;
  try {
    await auth.telegramUnlink();
    linked.value = false;
    linkUrl.value = null;
    linkToken.value = null;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : 'Не удалось отвязать Telegram';
  } finally {
    busy.value = false;
  }
}
</script>
