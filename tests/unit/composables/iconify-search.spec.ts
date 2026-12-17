import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIconifySearch } from '../../../app/composables/useIconifySearch';
import {
  buildIconSearchUrl,
  buildIconSvgUrl,
  isAbortError,
  parseSearchIcons,
  SEARCH_DEBOUNCE_MS,
  SEARCH_LIMIT,
  SEARCH_PREFIXES,
} from '../../../app/utils/iconify-api';

/**
 * O3: расширенный поиск Iconify — debounce 300 мс, отмена предыдущего запроса,
 * защита от устаревшего ответа и fallback на локальный subset при ошибке API.
 */

type FetchMock = ReturnType<typeof vi.fn>;

function jsonResponse(data: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => data } as Response;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('iconify-api — URL и разбор ответа', () => {
  it('URL поиска: query + prefixes + limit=64', () => {
    expect(buildIconSearchUrl('  taco  ')).toBe(
      'https://api.iconify.design/search?query=taco&prefixes=fluent-emoji,fluent-emoji-flat,noto&limit=64',
    );
    expect(SEARCH_PREFIXES).toEqual(['fluent-emoji', 'fluent-emoji-flat', 'noto']);
    expect(SEARCH_LIMIT).toBe(64);
  });

  it('URL SVG: prefix/name.svg; невалидное имя → null', () => {
    expect(buildIconSvgUrl('noto:pizza')).toBe('https://api.iconify.design/noto/pizza.svg');
    expect(buildIconSvgUrl('fluent-emoji-flat:taco')).toBe('https://api.iconify.design/fluent-emoji-flat/taco.svg');
    expect(buildIconSvgUrl('noto:../hack')).toBeNull();
    expect(buildIconSvgUrl('Bad Name:x')).toBeNull();
    expect(buildIconSvgUrl('no-prefix')).toBeNull();
  });

  it('parseSearchIcons: только валидные `prefix:name`, без дублей, ≤64', () => {
    expect(parseSearchIcons({ icons: ['noto:pizza', 'bad', 'noto:pizza', 'fluent-emoji:taco', 42] })).toEqual([
      'noto:pizza',
      'fluent-emoji:taco',
    ]);
    expect(parseSearchIcons({})).toEqual([]);
    expect(parseSearchIcons({ icons: Array.from({ length: 100 }, (_, i) => `noto:icon-${i}`) })).toHaveLength(64);
  });

  it('isAbortError распознаёт AbortError, но не обычные ошибки', () => {
    expect(isAbortError({ name: 'AbortError' })).toBe(true);
    expect(isAbortError(new Error('network'))).toBe(false);
  });
});

describe('useIconifySearch (O3)', () => {
  let fetchMock: FetchMock;

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('debounce 300 мс: до 300 мс запроса нет, после — один с нужным URL и signal', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ icons: ['noto:pizza'] }));
    const search = useIconifySearch(fetchMock as unknown as typeof fetch);

    search.schedule('pizza');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(0); // микротаски fetch/json
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(buildIconSearchUrl('pizza'));
    expect((init as RequestInit).signal).toBeInstanceOf(AbortSignal);
    expect(search.icons.value).toEqual(['noto:pizza']);
    expect(search.loading.value).toBe(false);
  });

  it('отмена предыдущего запроса: новый schedule абортит старый сигнал', async () => {
    const pending = deferred<unknown>();
    fetchMock.mockReturnValueOnce({ ok: true, json: () => pending.promise } as unknown as Response);
    fetchMock.mockResolvedValueOnce(jsonResponse({ icons: ['noto:taco'] }));
    const search = useIconifySearch(fetchMock as unknown as typeof fetch);

    search.schedule('p');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstSignal = (fetchMock.mock.calls[0]![1] as RequestInit).signal!;

    search.schedule('t');
    expect(firstSignal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(search.icons.value).toEqual(['noto:taco']);

    // Устаревший ответ не перезаписывает результат последнего запроса.
    pending.resolve({ icons: ['noto:stale'] });
    await vi.advanceTimersByTimeAsync(0);
    expect(search.icons.value).toEqual(['noto:taco']);
  });

  it('ошибка API → пустой результат и сообщение (fallback на локальный набор)', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const search = useIconifySearch(fetchMock as unknown as typeof fetch);

    search.schedule('pizza');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    await vi.advanceTimersByTimeAsync(0);
    expect(search.icons.value).toEqual([]);
    expect(search.error.value).toContain('локальный набор');
    expect(search.loading.value).toBe(false);
  });

  it('пустой запрос и cancel: запрос не уходит / отменяется, состояние очищается', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ icons: ['noto:pizza'] }));
    const search = useIconifySearch(fetchMock as unknown as typeof fetch);

    search.schedule('   ');
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(fetchMock).not.toHaveBeenCalled();

    search.schedule('pizza');
    search.cancel();
    await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(search.icons.value).toEqual([]);
    expect(search.loading.value).toBe(false);
    expect(search.error.value).toBeNull();
  });
});
