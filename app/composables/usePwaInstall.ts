/**
 * PWA-установка: слушаем нативный beforeinstallprompt, не переопределяя $pwa
 * (дубль ключа плагина ломает hydration — см. plugins/pwa.client.ts).
 * API кэшировать нельзя:tenant в заголовке, одинаковый URL ≠ одинаковые данные.
 */
import { onMounted, onScopeDispose, ref } from 'vue';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function usePwaInstall() {
  const canInstall = ref(false);
  const installed = ref(false);
  let promptEvent: InstallPromptEvent | null = null;

  function onBeforeInstall(event: Event): void {
    event.preventDefault();
    promptEvent = event as InstallPromptEvent;
    canInstall.value = true;
  }

  function onInstalled(): void {
    installed.value = true;
    canInstall.value = false;
    promptEvent = null;
  }

  async function promptInstall(): Promise<void> {
    if (!promptEvent) return;
    const event = promptEvent;
    promptEvent = null;
    canInstall.value = false;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') installed.value = true;
  }

  onMounted(() => {
    if (!import.meta.client) return;
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
  });

  onScopeDispose(() => {
    if (!import.meta.client) return;
    window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    window.removeEventListener('appinstalled', onInstalled);
  });

  return { canInstall, installed, promptInstall };
}
