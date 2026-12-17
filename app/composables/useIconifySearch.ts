/**
 * O3: расширенный поиск Iconify API с debounce 300 мс и отменой предыдущего
 * запроса через AbortController. Устаревшие ответы (от гонки запросов)
 * игнорируются по номеру запроса (generation) — результат всегда соответствует
 * последнему введённому тексту. При ошибке API возвращает пустой список:
 * пикер показывает локальный subset (fallback).
 */
import { ref, type Ref } from 'vue';
import {
  buildIconSearchUrl,
  isAbortError,
  parseSearchIcons,
  SEARCH_DEBOUNCE_MS,
} from '../utils/iconify-api';

export interface IconifySearchState {
  icons: Ref<string[]>;
  loading: Ref<boolean>;
  error: Ref<string | null>;
  /** Запланировать поиск (debounce); предыдущий запрос отменяется сразу. */
  schedule: (query: string) => void;
  /** Сброс: отменить timer и запрос, очистить состояние. */
  cancel: () => void;
}

/** fetchImpl инъекцируется в unit-тестах (реальный сетевой вызов не нужен). */
export function useIconifySearch(fetchImpl: typeof fetch = globalThis.fetch): IconifySearchState {
  const icons = ref<string[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let controller: AbortController | null = null;
  /** Номер актуального запроса — защита от stale response. */
  let generation = 0;

  async function run(query: string, id: number): Promise<void> {
    if (id !== generation) return;
    const current = new AbortController();
    controller = current;
    try {
      const response = await fetchImpl(buildIconSearchUrl(query), { signal: current.signal });
      if (!response.ok) throw new Error(`Iconify API HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (id !== generation || current.signal.aborted) return;
      icons.value = parseSearchIcons(data);
      error.value = null;
    } catch (cause) {
      // Отменённый запрос — ожидаемое событие, не ошибка пользователю.
      if (id !== generation || isAbortError(cause)) return;
      icons.value = [];
      error.value = 'Расширенный поиск недоступен — показан локальный набор';
    } finally {
      if (id === generation) {
        loading.value = false;
        controller = null;
      }
    }
  }

  function schedule(query: string): void {
    const id = ++generation;
    if (timer) clearTimeout(timer);
    controller?.abort(); // отмена предыдущего запроса сразу же
    controller = null;
    timer = null;

    const trimmed = query.trim();
    if (!trimmed) {
      icons.value = [];
      error.value = null;
      loading.value = false;
      return;
    }
    loading.value = true;
    error.value = null;
    timer = setTimeout(() => {
      timer = null;
      void run(trimmed, id);
    }, SEARCH_DEBOUNCE_MS);
  }

  function cancel(): void {
    generation += 1;
    if (timer) clearTimeout(timer);
    timer = null;
    controller?.abort();
    controller = null;
    loading.value = false;
    error.value = null;
    icons.value = [];
  }

  return { icons, loading, error, schedule, cancel };
}
