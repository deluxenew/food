/**
 * Чистая логика предзаказа ко времени (зеркало app schedule_slot.dart).
 *
 * Backend-окно (`backend/src/modules/orders/scheduling.ts`): не раньше чем
 * через 15 минут и не более 7 дней вперёд. Пресеты заведомо внутри окна,
 * «как можно скорее» → scheduledAt отсутствует в теле заказа.
 */

/** Варианты времени: asap (null) + 30 мин / 1 ч / 2 ч / 4 ч от now. */
export const SCHEDULE_PRESETS: readonly { id: string; label: string; offsetMinutes: number | null }[] = [
  { id: 'asap', label: 'Как можно скорее', offsetMinutes: null },
  { id: '30m', label: '+30 мин', offsetMinutes: 30 },
  { id: '1h', label: '+1 час', offsetMinutes: 60 },
  { id: '2h', label: '+2 часа', offsetMinutes: 120 },
  { id: '4h', label: '+4 часа', offsetMinutes: 240 },
];

export interface ScheduleOption {
  id: string;
  label: string;
  /** ISO-8601 UTC для тела POST /orders; null — «как можно скорее». */
  scheduledAt: string | null;
}

/** Слоты от [now] в пределах backend-окна (15 мин … 7 дней). */
export function buildScheduleOptions(now: Date = new Date()): ScheduleOption[] {
  return SCHEDULE_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    scheduledAt:
      preset.offsetMinutes === null
        ? null
        : new Date(now.getTime() + preset.offsetMinutes * 60_000).toISOString(),
  }));
}