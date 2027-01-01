import { describe, expect, it } from 'vitest';
import { buildScheduleOptions, SCHEDULE_PRESETS } from '../../../app/utils/schedule';

/**
 * Слоты предзаказа ко времени (зеркало Flutter schedule_slot.dart).
 * Backend-окно: не раньше чем через 15 минут, не более 7 дней вперёд —
 * все пресеты (30м/1ч/2ч/4ч) заведомо внутри окна.
 */

describe('buildScheduleOptions', () => {
  it('пять вариантов: asap + 30 мин / 1 ч / 2 ч / 4 ч', () => {
    const options = buildScheduleOptions(new Date('2026-12-13T10:00:00.000Z'));
    expect(options.map((option) => option.id)).toEqual(['asap', '30m', '1h', '2h', '4h']);
    expect(options.map((option) => option.label)).toEqual([
      'Как можно скорее',
      '+30 мин',
      '+1 час',
      '+2 часа',
      '+4 часа',
    ]);
  });

  it('asap → scheduledAt null (поле не отправляется)', () => {
    const options = buildScheduleOptions(new Date('2026-12-13T10:00:00.000Z'));
    expect(options[0]?.scheduledAt).toBeNull();
  });

  it('пресеты — ISO-8601 UTC от now с заданным смещением', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const options = buildScheduleOptions(now);
    expect(options[1]?.scheduledAt).toBe('2026-12-13T10:30:00.000Z');
    expect(options[2]?.scheduledAt).toBe('2026-12-13T11:00:00.000Z');
    expect(options[3]?.scheduledAt).toBe('2026-12-13T12:00:00.000Z');
    expect(options[4]?.scheduledAt).toBe('2026-12-13T14:00:00.000Z');
  });

  it('все смещённые слоты внутри backend-окна (≥15 мин … ≤7 дней)', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    for (const preset of SCHEDULE_PRESETS) {
      if (preset.offsetMinutes === null) continue;
      expect(preset.offsetMinutes).toBeGreaterThanOrEqual(15);
      expect(preset.offsetMinutes * 60_000).toBeLessThanOrEqual(weekMs);
    }
    for (const option of buildScheduleOptions(now)) {
      if (option.scheduledAt === null) continue;
      const delta = new Date(option.scheduledAt).getTime() - now.getTime();
      expect(delta).toBeGreaterThanOrEqual(15 * 60_000);
      expect(delta).toBeLessThanOrEqual(weekMs);
    }
  });
});