import { describe, expect, it } from 'vitest';
import {
  formatTodayHours,
  isOpenAt,
  normalizeWorkingHours,
  todayWindows,
} from '../../../app/utils/tenant-hours';

// Понедельник 2026-12-21, локальное время — детерминированно при любом TZ раннера.
const mondayMorning = new Date(2026, 11, 21, 9, 30);
const mondayNoon = new Date(2026, 11, 21, 12, 0);
const mondayEvening = new Date(2026, 11, 21, 22, 30);
const tuesdayNoon = new Date(2026, 11, 22, 12, 0);

describe('normalizeWorkingHours', () => {
  it('jsonb-массив backend [{ day, open, close }]', () => {
    expect(
      normalizeWorkingHours([
        { day: 'mon', open: '10:00', close: '22:00' },
        { day: 'MON', open: '14:00', close: '20:00' },
      ]),
    ).toEqual([
      { day: 'mon', opensAt: '10:00', closesAt: '22:00' },
      { day: 'mon', opensAt: '14:00', closesAt: '20:00' },
    ]);
  });

  it('web-словарь (DayHours): open: false — выходной', () => {
    expect(
      normalizeWorkingHours({
        mon: { open: true, opensAt: '10:00', closesAt: '22:00' },
        sun: { open: false, opensAt: '', closesAt: '' },
      }),
    ).toEqual([{ day: 'mon', opensAt: '10:00', closesAt: '22:00' }]);
  });

  it('legacy-словарь { mon: [{ open, close }] }', () => {
    expect(normalizeWorkingHours({ mon: [{ open: '10:00', close: '23:00' }] })).toEqual([
      { day: 'mon', opensAt: '10:00', closesAt: '23:00' },
    ]);
  });

  it('словарь со строковыми open/close (формат парсера приложения)', () => {
    expect(normalizeWorkingHours({ tue: { open: '11:00', close: '21:00' } })).toEqual([
      { day: 'tue', opensAt: '11:00', closesAt: '21:00' },
    ]);
  });

  it('пусто/невалидно/неизвестный день → null (24/7)', () => {
    expect(normalizeWorkingHours([])).toBeNull();
    expect(normalizeWorkingHours(null)).toBeNull();
    expect(normalizeWorkingHours(undefined)).toBeNull();
    expect(normalizeWorkingHours('oops')).toBeNull();
    expect(normalizeWorkingHours({})).toBeNull();
    expect(normalizeWorkingHours([{ day: 'funday', open: '10:00', close: '22:00' }])).toBeNull();
    expect(normalizeWorkingHours([{ day: 'mon', open: '25:00', close: '22:00' }])).toBeNull();
    expect(normalizeWorkingHours([{ day: 'mon', open: '10:00' }])).toBeNull();
  });
});

describe('isOpenAt', () => {
  const hours = normalizeWorkingHours([{ day: 'mon', open: '10:00', close: '22:00' }]);

  it('null (24/7) → всегда открыто', () => {
    expect(isOpenAt(null, mondayNoon)).toBe(true);
  });

  it('внутри окна — открыто; до открытия и после закрытия — закрыто', () => {
    expect(isOpenAt(hours, mondayMorning)).toBe(false); // 9:30 < 10:00
    expect(isOpenAt(hours, mondayNoon)).toBe(true);
    expect(isOpenAt(hours, mondayEvening)).toBe(false); // 22:30 ≥ 22:00
  });

  it('окна на сегодня нет → закрыто', () => {
    expect(isOpenAt(hours, tuesdayNoon)).toBe(false);
  });
});

describe('todayWindows', () => {
  it('только окна сегодняшнего дня', () => {
    const hours = normalizeWorkingHours([
      { day: 'mon', open: '10:00', close: '12:00' },
      { day: 'mon', open: '14:00', close: '20:00' },
      { day: 'tue', open: '10:00', close: '22:00' },
    ]);
    expect(todayWindows(hours, mondayNoon)).toEqual([
      { day: 'mon', opensAt: '10:00', closesAt: '12:00' },
      { day: 'mon', opensAt: '14:00', closesAt: '20:00' },
    ]);
  });

  it('null (24/7) → пустой список', () => {
    expect(todayWindows(null, mondayNoon)).toEqual([]);
  });
});

describe('formatTodayHours', () => {
  const labels = { allDay: 'Круглосуточно', dayOff: 'Выходной' };

  it('null → круглосуточно', () => {
    expect(formatTodayHours(null, mondayNoon, labels)).toBe('Круглосуточно');
  });

  it('окна → «HH:mm–HH:mm», несколько через запятую', () => {
    const hours = normalizeWorkingHours([
      { day: 'mon', open: '10:00', close: '12:00' },
      { day: 'mon', open: '14:00', close: '20:00' },
    ]);
    expect(formatTodayHours(hours, mondayNoon, labels)).toBe('10:00–12:00, 14:00–20:00');
  });

  it('окон на сегодня нет → выходной', () => {
    const hours = normalizeWorkingHours([{ day: 'tue', open: '10:00', close: '22:00' }]);
    expect(formatTodayHours(hours, mondayNoon, labels)).toBe('Выходной');
  });
});