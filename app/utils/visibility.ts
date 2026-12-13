/**
 * Отслеживание видимости элемента (P1-9): колбэк срабатывает только когда
 * элемент достаточно долго непрерывно виден — доля пересечения >= threshold
 * в течение не меньше minVisibleMs. Уход элемента сбрасывает таймер.
 * Возвращает функцию отписки (disconnect + очистка таймера).
 */

export interface VisibilityOptions {
  /** Доля площади элемента во вьюпорте (0..1). */
  threshold: number;
  /** Сколько мс элемент должен быть непрерывно виден. */
  minVisibleMs: number;
  /** Колбэк: элемент достаточно долго был виден (вызывается один раз). */
  onVisible: () => void;
}

export function observeVisibility(el: HTMLElement, options: VisibilityOptions): () => void {
  // Среда без IntersectionObserver (SSR/старые браузеры) — ничего не отслеживаем.
  if (typeof IntersectionObserver === 'undefined') return () => {};

  let visibleSince: number | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let fired = false;

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      const sufficientlyVisible = entry.isIntersecting && entry.intersectionRatio >= options.threshold;
      if (sufficientlyVisible) {
        if (visibleSince === null) visibleSince = Date.now();
        if (timer === null && !fired) {
          timer = setTimeout(() => {
            timer = null;
            // visibleSince !== null — элемент не уходил, таймер бы был очищен.
            if (visibleSince !== null && !fired) {
              fired = true;
              options.onVisible();
            }
          }, options.minVisibleMs);
        }
      } else {
        // Элемент ушёл из виду — непрерывность прервана.
        visibleSince = null;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
      }
    },
    { threshold: options.threshold },
  );

  observer.observe(el);

  return () => {
    observer.disconnect();
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    visibleSince = null;
  };
}
