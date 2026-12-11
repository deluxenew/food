/** Дата-утилиты на dayjs. */

import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/ru';

import type { ISODateTime } from '../types/common';

dayjs.extend(relativeTime);
dayjs.locale('ru');

export function formatDate(value: ISODateTime): string {
  return dayjs(value).format('DD.MM.YYYY');
}

export function formatDateTime(value: ISODateTime): string {
  return dayjs(value).format('DD.MM.YYYY HH:mm');
}

export function formatTime(value: ISODateTime): string {
  return dayjs(value).format('HH:mm');
}

/** "5 минут назад" и т.п. */
export function fromNow(value: ISODateTime): string {
  return dayjs(value).fromNow();
}

export function minutesFromNow(minutes: number): ISODateTime {
  return dayjs().add(minutes, 'minute').toISOString();
}

export function daysAgoISO(days: number): ISODateTime {
  return dayjs().subtract(days, 'day').toISOString();
}

export function isSameDay(a: ISODateTime, b: ISODateTime): boolean {
  return dayjs(a).isSame(dayjs(b), 'day');
}

export const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type DayKey = (typeof DAY_KEYS)[number];

export const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Понедельник',
  tue: 'Вторник',
  wed: 'Среда',
  thu: 'Четверг',
  fri: 'Пятница',
  sat: 'Суббота',
  sun: 'Воскресенье',
};