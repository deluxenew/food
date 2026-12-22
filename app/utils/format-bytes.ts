/** Читабельный формат размеров файла («512 Б», «1,5 КБ», «5 МБ»). */

const UNITS = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ'] as const;

/**
 * Байты → строка с русской локалью (запятая-разделитель).
 * Отрицательные/NaN → «0 Б». Выше «Б» — дробная часть (по умолчанию 1 знак).
 */
export function formatBytes(bytes: number, fractionDigits = 1): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  let value = safe;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const fractionCount = unitIndex === 0 ? 0 : fractionDigits;
  const formatted = value.toLocaleString('ru-RU', {
    minimumFractionDigits: fractionCount,
    maximumFractionDigits: fractionCount,
  });
  return `${formatted} ${UNITS[unitIndex]}`;
}
