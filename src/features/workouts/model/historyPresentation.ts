import type { AppLocale } from '../../../shared/i18n/messages';
import { getLocalDateKey, isLocalDateKey } from '../../../shared/utils/localCalendar';
import type { WorkoutHistoryDetails, WorkoutHistoryQuery, WorkoutHistorySummary, WorkoutHistoryExercise } from '../domain/workoutHistory';
import type { ExerciseTrackingType } from '../domain/exercise';
import type { ExerciseProgressGroup } from '../domain/exerciseProgress';
import type { CompletedSet } from '../domain/workout';
import { failure, success, type WorkoutResult } from '../domain/workout';
import { getHistoryMessages, type HistoryMessages } from './historyMessages';

export type HistoryFilters = Readonly<{ from: string; to: string; exerciseId?: WorkoutHistoryQuery['exerciseId']; templateId?: string; order: 'newestFirst' | 'oldestFirst' }>;
export const emptyHistoryFilters: HistoryFilters = { from: '', to: '', order: 'newestFirst' };
function calendarInput(text: string) {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text.trim());
  const key = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
  return isLocalDateKey(key) ? key : null;
}
/** Construct local midnight, then the next local midnight (DST days are not always 24h). */
export function localHistoryQuery(filters: HistoryFilters): WorkoutResult<WorkoutHistoryQuery> {
  const bounds: { from?: string; to?: string } = {};
  for (const field of ['from', 'to'] as const) {
    if (!filters[field].trim()) continue;
    const key = calendarInput(filters[field]); if (!key) return failure('invalidValue', 'localDates');
    const [year, month, day] = key.split('-').map(Number), date = new Date(0);
    date.setFullYear(year, month - 1, day); date.setHours(0, 0, 0, 0);
    if (getLocalDateKey(date) !== key) return failure('invalidValue', 'localDates');
    if (field === 'to') { date.setDate(date.getDate() + 1); date.setMilliseconds(-1); }
    bounds[field] = date.toISOString();
  }
  if (bounds.from && bounds.to && bounds.from > bounds.to) return failure('invalidValue', 'localDates');
  return success({ ...bounds, order: filters.order, ...(filters.exerciseId ? { exerciseId: filters.exerciseId } : {}), ...(filters.templateId ? { templateId: filters.templateId } : {}) });
}
export const historyRoutes = {
  list: '/workout-history' as const, progress: '/workout-progress' as const,
  detail: (id: string) => ({ pathname: '/workout-history/[id]' as const, params: { id } }),
};
export function formatHistoryDate(at: string, locale: AppLocale, short = false): string {
  return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-GB', short ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(at));
}
/** Exact scaled integers; never round measurements or aggregates through a Number. */
export function historyNumber(value: number | string, locale: AppLocale, scale = 1): string {
  const n = BigInt(value), divisor = BigInt(scale), whole = n / divisor, remainder = n % divisor;
  // Hermes' Intl formatter can reject BigInt; group the exact integer text instead.
  const integer = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'ru' ? '\u00a0' : ',');
  const fraction = remainder.toString().padStart(String(scale).length - 1, '0').replace(/0+$/, '');
  return integer + (fraction ? (locale === 'ru' ? ',' : '.') + fraction : '');
}
/** Presentation only: round integer units exactly and mark every approximation. */
export function historyDisplayNumber(value: number | string, locale: AppLocale, scale = 1): string {
  const n = BigInt(value), divisor = BigInt(scale);
  if (divisor <= 100n || n % (divisor / 100n) === 0n) return historyNumber(value, locale, scale);
  const hundredths = (n * 100n + divisor / 2n) / divisor;
  if (n > 0n && hundredths === 0n) return `<${historyNumber(1, locale, 100)}`;
  return `≈${historyNumber(hundredths.toString(), locale, 100)}`;
}
/** Short labels; the exact observed value remains in each point's accessible label. */
export function historyChartNumber(value: number, locale: AppLocale, scale = 1): string {
  const n = BigInt(value);
  for (const [factor, ru, en] of [[1000000000, 'млрд', 'B'], [1000000, 'млн', 'M'], [1000, 'тыс.', 'k']] as const) {
    if (n >= BigInt(scale) * BigInt(factor)) return `${historyDisplayNumber(value, locale, scale * factor)} ${locale === 'ru' ? ru : en}`;
  }
  return historyDisplayNumber(value, locale, scale);
}
export function historyDuration(ms: number | null, locale: AppLocale): string {
  const c = getHistoryMessages(locale); if (ms === null) return c.unknown;
  if (ms < 60000) return `${historyDisplayNumber(ms, locale, 1000)} ${c.seconds}`;
  const minutes = Math.floor(ms / 60000), hours = Math.floor(minutes / 60);
  return hours ? `${hours} ${c.hours} ${minutes % 60} ${c.minutes}` : `${minutes} ${c.minutes}`;
}
export const historyName = (s: Pick<WorkoutHistorySummary, 'name'>, copy: HistoryMessages) => s.name ?? copy.unnamed;
export function recordedSetText(set: CompletedSet, locale: AppLocale): string {
  const c = getHistoryMessages(locale), parts: string[] = [];
  if (set.weight !== undefined) parts.push(`${historyDisplayNumber(set.weight, locale, 1000)} ${c.kg}`);
  if (set.reps !== undefined) parts.push(`${historyDisplayNumber(set.reps, locale)} ${c.reps}`);
  if (set.duration !== undefined) parts.push(`${historyDisplayNumber(set.duration, locale, 1000)} ${c.seconds}`);
  if (set.distance !== undefined) parts.push(`${historyDisplayNumber(set.distance, locale, 1000)} ${c.meters}`);
  return parts.join(' · ') || c.unknown;
}
export function historySetRows(row: WorkoutHistoryExercise, locale: AppLocale) {
  const copy = getHistoryMessages(locale);
  if (row.executionSets) return row.executionSets.map(slot => {
    const result = row.completedSets.find(s => s.id === slot.resultSetId);
    return { id: slot.id, order: slot.order, status: slot.status, extra: slot.source === 'extra', text: result ? recordedSetText(result, locale) : slot.status === 'skipped' ? copy.skipped : copy.unresolved };
  });
  return row.completedSets.map(set => ({ id: set.id, order: set.order, status: 'completed' as const, extra: false, text: recordedSetText(set, locale) }));
}
export type ChartMetric = 'weight' | 'reps' | 'duration' | 'distance';
export type HistoryChartPoint = Readonly<{ sessionId: string; at: string; value: number }>;
export function historyChartMetrics(group: ExerciseProgressGroup): ChartMetric[] {
  if (group.trackingType === 'reps') return ['reps'];
  if (group.trackingType === 'weightReps') return ['weight', 'reps'];
  const metrics: ChartMetric[] = [];
  if (group.totalDurationMs !== null) metrics.push('duration');
  if (group.totalDistanceMm !== null) metrics.push('distance');
  return metrics.length ? metrics : ['duration'];
}
export function historyChartData(details: readonly WorkoutHistoryDetails[], exerciseId: string, tracking: ExerciseTrackingType, metric: ChartMetric): readonly HistoryChartPoint[] {
  if (tracking === 'duration' && (metric === 'weight' || metric === 'reps') || tracking === 'reps' && metric !== 'reps' || tracking === 'weightReps' && (metric === 'duration' || metric === 'distance')) return [];
  return details.flatMap(session => {
    if (session.status !== 'completed') return [];
    const values = session.exercises.filter(row => row.exerciseId === exerciseId && row.trackingType === tracking).flatMap(row => row.completedSets).flatMap(set => set[metric] === undefined ? [] : [set[metric]!]);
    return values.length ? [{ sessionId: session.id, at: session.startedAt, value: values.reduce((max, value) => Math.max(max, value), 0) }] : [];
  }).sort((a, b) => a.at.localeCompare(b.at) || a.sessionId.localeCompare(b.sessionId));
}
export function trainingDashboard(history: readonly WorkoutHistorySummary[], now: Date) {
  const completed = history.filter(s => s.status === 'completed'), today = new Date(now);
  today.setHours(0, 0, 0, 0); const first = new Date(today); first.setDate(first.getDate() - 27);
  const end = new Date(today); end.setDate(end.getDate() + 1);
  const recent = completed.filter(s => Date.parse(s.startedAt) >= first.getTime() && Date.parse(s.startedAt) < end.getTime());
  return { totalWorkouts: completed.length, completedSets: completed.reduce((n, s) => n + s.completedSetCount, 0), activeLocalDays: new Set(completed.map(s => getLocalDateKey(new Date(s.startedAt)))).size,
    recentWorkouts: recent.length, workoutsPerWeek: recent.length / 4 };
}
export function historyFailure(error: string, copy: HistoryMessages, path?: string): string {
  if (error === 'corruptData') return copy.corrupt;
  if (error === 'unsupportedSchema') return copy.unsupported;
  if (error === 'writeUncertain') return copy.uncertain;
  if (error === 'unknownExercise' || error === 'invalidSession') return copy.repeatError;
  if (error === 'notFound' && path !== 'exerciseId') return copy.missing;
  if (error === 'conflict') return path === 'activeSession' ? copy.activeConflict : copy.unsafeActive;
  if (path === 'localDates') return copy.invalidDate;
  return copy.error;
}
