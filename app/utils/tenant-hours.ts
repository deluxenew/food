/**
 * Рабочие часы точки: нормализация и проверка «открыто сейчас» (только
 * отображение — авторитетная проверка на backend, 422 ORDER_NOT_AVAILABLE
 * при оформлении заказа).
 *
 * Разбираются три формата `workingHours`/`hours`:
 *  - jsonb-массив backend: `[{ day: 'mon', open: '10:00', close: '23:00' }]`
 *    (единственный источник истины; парсер backend — orders/working-hours.ts);
 *  - web-словарь (mock-данные, тип DayHours):
 *    `{ mon: { open: true, opensAt: '10:00', closesAt: '22:00' } }`;
 *  - legacy-словарь: `{ mon: [{ open: '10:00', close: '22:00' }] }`
 *    (данные до миграции 002_working_hours_array.sql).
 *
 * Пусто / не-массив / ни одной валидной записи → null = «круглосуточно»
 * (та же семантика, что у backend).
 */

/** Одно окно работы: день (mon..sun) + время открытия/закрытия «HH:mm». */
export interface HoursWindow {
  day: string;
  opensAt: string;
  closesAt: string;
}

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

/** 'HH:mm' → минуты от полуночи; невалидный формат → null. */
function parseTime(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** Ключ дня недели для даты (локальное время): mon..sun. */
function dayKeyOf(at: Date): string {
  // getDay(): 0 = воскресенье → смещаем так, чтобы понедельник = 0.
  return DAY_KEYS[(at.getDay() + 6) % 7]!;
}

function pushWindow(target: HoursWindow[], day: string, open: unknown, close: unknown): void {
  if (parseTime(open) === null || parseTime(close) === null) return;
  target.push({ day, opensAt: String(open).trim(), closesAt: String(close).trim() });
}

/**
 * Нормализует workingHours из любого из трёх форматов.
 * null — «круглосуточно» (расписания нет или нечего взять).
 */
export function normalizeWorkingHours(raw: unknown): HoursWindow[] | null {
  const windows: HoursWindow[] = [];

  if (Array.isArray(raw)) {
    // Формат backend: [{ day, open, close }] (регистр дня не важен).
    for (const entry of raw) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const day = typeof record.day === 'string' ? record.day.toLowerCase() : '';
      if (!(DAY_KEYS as readonly string[]).includes(day)) continue;
      pushWindow(windows, day, record.open ?? record.opensAt, record.close ?? record.closesAt);
    }
  } else if (typeof raw === 'object' && raw !== null) {
    for (const [rawDay, value] of Object.entries(raw as Record<string, unknown>)) {
      const day = rawDay.toLowerCase();
      if (!(DAY_KEYS as readonly string[]).includes(day)) continue;
      if (Array.isArray(value)) {
        // Legacy-словарь: { mon: [{ open, close }, ...] }.
        for (const entry of value) {
          if (typeof entry !== 'object' || entry === null) continue;
          const record = entry as Record<string, unknown>;
          pushWindow(windows, day, record.open ?? record.opensAt, record.close ?? record.closesAt);
        }
      } else if (typeof value === 'object' && value !== null) {
        // Web-словарь (DayHours): open — булев флаг выходного, а не время.
        const record = value as Record<string, unknown>;
        if (record.open === false) continue;
        pushWindow(windows, day, record.opensAt ?? record.open, record.closesAt ?? record.close);
      }
    }
  }

  return windows.length > 0 ? windows : null;
}

/** Окна работы на день `at` (локальное время); null (24/7) → []. */
export function todayWindows(hours: HoursWindow[] | null, at: Date): HoursWindow[] {
  if (hours === null) return [];
  const day = dayKeyOf(at);
  return hours.filter((window) => window.day === day);
}

/**
 * «Открыто сейчас»: null (24/7) → true; иначе хотя бы одно окно сегодня
 * покрывает момент. Грубая проверка того же дня (ночное окно close ≤ open
 * через полночь не трактуется) — как в Flutter-приложении.
 */
export function isOpenAt(hours: HoursWindow[] | null, at: Date): boolean {
  if (hours === null) return true;
  const day = dayKeyOf(at);
  const minutes = at.getHours() * 60 + at.getMinutes();
  return hours.some((window) => {
    if (window.day !== day) return false;
    const opens = parseTime(window.opensAt);
    const closes = parseTime(window.closesAt);
    return opens !== null && closes !== null && minutes >= opens && minutes < closes;
  });
}

/**
 * Человекочитаемое «часы сегодня»: «10:00–22:00» (несколько окон — через
 * запятую); labels.allDay — когда расписания нет (24/7), labels.dayOff —
 * когда на сегодня окон нет.
 */
export function formatTodayHours(
  hours: HoursWindow[] | null,
  at: Date,
  labels: { allDay: string; dayOff: string },
): string {
  if (hours === null) return labels.allDay;
  const windows = todayWindows(hours, at);
  if (windows.length === 0) return labels.dayOff;
  return windows.map((window) => `${window.opensAt}–${window.closesAt}`).join(', ');
}