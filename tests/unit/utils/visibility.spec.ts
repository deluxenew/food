import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeVisibility } from '../../../app/utils/visibility';

/**
 * Fake IntersectionObserver: копит el, позволяет сымитировать изменения
 * видимости через emit(ratio, isIntersecting).
 */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  private callback: (entries: Array<{ isIntersecting: boolean; intersectionRatio: number }>) => void;
  observed: unknown[] = [];
  disconnected = false;

  constructor(callback: FakeIntersectionObserver['callback']) {
    this.callback = callback;
    FakeIntersectionObserver.instances.push(this);
  }

  observe(el: unknown): void {
    this.observed.push(el);
  }

  disconnect(): void {
    this.disconnected = true;
  }

  emit(isIntersecting: boolean, intersectionRatio: number): void {
    this.callback([{ isIntersecting, intersectionRatio }]);
  }
}

function withFakeIO(fn: () => void): void {
  const g = globalThis as { IntersectionObserver?: unknown };
  const previous = g.IntersectionObserver;
  g.IntersectionObserver = FakeIntersectionObserver;
  try {
    fn();
  } finally {
    g.IntersectionObserver = previous;
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeIntersectionObserver.instances = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe('observeVisibility (P1-9)', () => {
  it('вызывает onVisible один раз, если элемент виден >= minVisibleMs непрерывно', () => {
    withFakeIO(() => {
      const onVisible = vi.fn();
      const stop = observeVisibility({} as HTMLElement, {
        threshold: 0.5,
        minVisibleMs: 1000,
        onVisible,
      });
      const io = FakeIntersectionObserver.instances[0]!;
      expect(io.observed).toHaveLength(1);

      io.emit(true, 0.6);
      vi.advanceTimersByTime(999);
      expect(onVisible).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(onVisible).toHaveBeenCalledTimes(1);
      stop();
    });
  });

  it('уход элемента до истечения времени сбрасывает таймер — onVisible не вызывается', () => {
    withFakeIO(() => {
      const onVisible = vi.fn();
      const stop = observeVisibility({} as HTMLElement, {
        threshold: 0.5,
        minVisibleMs: 1000,
        onVisible,
      });
      const io = FakeIntersectionObserver.instances[0]!;

      io.emit(true, 0.6);
      vi.advanceTimersByTime(500);
      io.emit(false, 0); // ушёл
      vi.advanceTimersByTime(1000);
      expect(onVisible).not.toHaveBeenCalled();
      stop();
    });
  });

  it('доля ниже threshold не запускает отсчёт', () => {
    withFakeIO(() => {
      const onVisible = vi.fn();
      const stop = observeVisibility({} as HTMLElement, {
        threshold: 0.5,
        minVisibleMs: 1000,
        onVisible,
      });
      const io = FakeIntersectionObserver.instances[0]!;

      io.emit(true, 0.4);
      vi.advanceTimersByTime(5000);
      expect(onVisible).not.toHaveBeenCalled();
      stop();
    });
  });

  it('повторная видимость после ухода засчитывается заново (до первого срабатывания)', () => {
    withFakeIO(() => {
      const onVisible = vi.fn();
      const stop = observeVisibility({} as HTMLElement, {
        threshold: 0.5,
        minVisibleMs: 1000,
        onVisible,
      });
      const io = FakeIntersectionObserver.instances[0]!;

      io.emit(true, 0.6);
      vi.advanceTimersByTime(500);
      io.emit(false, 0);
      io.emit(true, 0.6);
      vi.advanceTimersByTime(1000);
      expect(onVisible).toHaveBeenCalledTimes(1);
      stop();
    });
  });

  it('stop() отписывает observer и не даёт onVisible после cleanup', () => {
    withFakeIO(() => {
      const onVisible = vi.fn();
      const stop = observeVisibility({} as HTMLElement, {
        threshold: 0.5,
        minVisibleMs: 1000,
        onVisible,
      });
      const io = FakeIntersectionObserver.instances[0]!;

      io.emit(true, 0.6);
      stop();
      expect(io.disconnected).toBe(true);
      vi.advanceTimersByTime(5000);
      expect(onVisible).not.toHaveBeenCalled();
    });
  });
});
