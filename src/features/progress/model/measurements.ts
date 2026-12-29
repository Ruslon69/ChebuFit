import { isLocalDateKey, type LocalDateKey } from '../../../shared/utils/localCalendar';
import { parseScaledDecimal } from '../../../shared/utils/scaledDecimal';
import type { AppLocale } from '../../../shared/i18n/messages';

export const metrics = ['weight', 'waist', 'hips', 'chest'] as const;
export type Metric = typeof metrics[number];
// Grams for body weight, millimetres for circumferences.
export type Reading = Readonly<{ metric: Metric; day: LocalDateKey; value: number }>;
export const isMetric = (value: unknown): value is Metric => metrics.some(metric => metric === value);
export function parseReading(metric: Metric, text: string) {
  const value = parseScaledDecimal(text, metric === 'weight' ? 3 : 1, Number.MAX_SAFE_INTEGER, 20);
  return value !== null && value > 0 ? value : null;
}

export function displayValue(metric: Metric, value: number, locale: AppLocale) {
  const places = metric === 'weight' ? 3 : 1;
  const digits = String(Math.abs(value)).padStart(places + 1, '0');
  const fraction = digits.slice(-places).replace(/0+$/, '');
  return (value < 0 ? '−' : '') + digits.slice(0, -places) + (fraction ? (locale === 'ru' ? ',' : '.') + fraction : '');
}

export const displayDay = (day: LocalDateKey) => day.split('-').reverse().join('.');
export function parseDay(text: string, today: LocalDateKey) {
  const day = text.trim().split('.').reverse().join('-');
  return /^\d{2}\.\d{2}\.\d{4}$/.test(text.trim()) && isLocalDateKey(day) && day <= today ? day : null;
}

export type Period = 30 | 90 | 'all';
const dayIndex = (day: LocalDateKey) => Date.parse(day + 'T00:00:00Z') / 86400000;

export function series(readings: readonly Reading[], metric: Metric, today: LocalDateKey, period: Period = 'all') {
  const end = dayIndex(today);
  return readings.filter(item => item.metric === metric && item.day <= today
    && (period === 'all' || end - dayIndex(item.day) < period))
    .sort((a, b) => a.day < b.day ? -1 : a.day > b.day ? 1 : 0);
}

// X is elapsed calendar time. Bound the number of native views, retaining extrema in each bucket.
export function chartPoints(sorted: readonly Reading[]) {
  if (!sorted.length) return [];
  const first = dayIndex(sorted[0].day);
  const span = dayIndex(sorted[sorted.length - 1].day) - first;
  const points = [sorted[0]];
  const stride = Math.max(1, Math.ceil((sorted.length - 2) / 30));
  for (let i = 1; i < sorted.length - 1; i += stride) {
    let low = sorted[i], high = sorted[i];
    for (let j = i + 1; j < Math.min(i + stride, sorted.length - 1); j++) {
      if (sorted[j].value < low.value) low = sorted[j];
      if (sorted[j].value > high.value) high = sorted[j];
    }
    if (low === high) points.push(low);
    else points.push(...(low.day < high.day ? [low, high] : [high, low]));
  }
  if (sorted.length > 1) points.push(sorted[sorted.length - 1]);
  const min = Math.min(...points.map(p => p.value)), max = Math.max(...points.map(p => p.value));
  return points.map(p => ({
    ...p, x: span ? (dayIndex(p.day) - first) / span : 0.5,
    y: max === min ? 0.5 : 0.1 + ((max - p.value) / (max - min)) * 0.8,
  }));
}
