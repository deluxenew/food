/** Тема light/dark с persist в cookie. */

export type ThemeMode = 'light' | 'dark';

const THEME_COOKIE = 'sp_theme';

export function useTheme() {
  const mode = useState<ThemeMode>('theme-mode', () => 'light');
  const cookie = useCookie<ThemeMode>(THEME_COOKIE, { default: () => 'light' });

  function apply(): void {
    if (import.meta.client) {
      document.documentElement.classList.toggle('dark', mode.value === 'dark');
    }
  }

  function setMode(next: ThemeMode): void {
    mode.value = next;
    cookie.value = next;
    apply();
  }

  function toggle(): void {
    setMode(mode.value === 'dark' ? 'light' : 'dark');
  }

  /** Инициализация из cookie (вызывается плагином theme.client.ts). */
  function init(): ThemeMode {
    const stored = cookie.value;
    if (stored === 'dark' || stored === 'light') {
      mode.value = stored;
    } else if (import.meta.client && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      mode.value = 'dark';
    }
    apply();
    return mode.value;
  }

  return { mode: computed(() => mode.value), setMode, toggle, init };
}