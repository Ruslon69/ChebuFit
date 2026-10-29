import { parseExerciseId, trackingTypes, type ExerciseId, type ExerciseTrackingType } from './exercise';

declare const grams: unique symbol;
declare const milliseconds: unique symbol;
declare const millimeters: unique symbol;
/** Stored metric integers, never floating-point kilograms/seconds/meters. */
export type WeightGrams = number & { readonly [grams]: true };
export type DurationMilliseconds = number & { readonly [milliseconds]: true };
export type DistanceMillimeters = number & { readonly [millimeters]: true };
export type WorkoutResult<T> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; error:
  'invalidTemplate' | 'invalidSession' | 'invalidSet' | 'invalidValue' | 'invalidId' | 'invalidTimestamp' |
  'unknownExercise' | 'duplicateId' | 'notFound' | 'invalidOrder' | 'invalidTransition' | 'conflict' |
  'limitExceeded' | 'storageUnavailable' | 'corruptData' | 'unsupportedSchema' | 'writeUncertain'; path?: string }>;
export const workoutLimits = Object.freeze({ templates: 1000, sessions: 10000, exercises: 200, sets: 200, name: 120, text: 2000 } as const);
export type PlannedSetTargets = Readonly<{ targetReps?: number; targetWeight?: WeightGrams; targetDuration?: DurationMilliseconds; targetDistance?: DistanceMillimeters }>;
export type PlannedSet = PlannedSetTargets & Readonly<{ id: string; order: number }>;
export type WorkoutTemplateExercise = Readonly<{ id: string; exerciseId: ExerciseId; order: number; plannedSets: readonly PlannedSet[]; notes?: string }>;
export type WorkoutTemplate = Readonly<{ id: string; name: string; description?: string; exercises: readonly WorkoutTemplateExercise[]; createdAt: string; updatedAt: string }>;
export type SetMeasurements = Readonly<{ reps?: number; weight?: WeightGrams; duration?: DurationMilliseconds; distance?: DistanceMillimeters; completedAt?: string }>;
export type CompletedSet = SetMeasurements & Readonly<{ id: string; order: number }>;
export type WorkoutSessionExercise = Readonly<{
  id: string; exerciseId: ExerciseId; order: number; sets: readonly CompletedSet[]; notes?: string;
  /** Only the tracking contract and planned targets are snapshotted, not mutable names/artwork. */
  trackingType: ExerciseTrackingType; plannedSets: readonly PlannedSet[];
}>;
export type WorkoutSessionStatus = 'inProgress' | 'completed' | 'cancelled';
export type WorkoutSession = Readonly<{ id: string; templateId?: string; startedAt: string; completedAt?: string; status: WorkoutSessionStatus; exercises: readonly WorkoutSessionExercise[] }>;

export const success = <T,>(value: T): WorkoutResult<T> => ({ ok: true, value });
export const failure = (error: Extract<WorkoutResult<never>, { ok: false }>['error'], path?: string): Extract<WorkoutResult<never>, { ok: false }> => ({ ok: false, error, ...(path ? { path } : {}) });
export const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
export const hasOnlyKeys = (value: Record<string, unknown>, allowed: readonly string[]) => Object.keys(value).every(key => allowed.includes(key));
export const isWorkoutId = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
export const isMetricInteger = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);
export const isWorkoutText = (value: unknown, max: number = workoutLimits.text): value is string => typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
/** Descriptions may contain LF paragraphs; names and exercise notes stay single-line. */
export const isWorkoutDescription = (value: unknown): value is string => typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= workoutLimits.text && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(value);
export const isWorkoutTimestamp = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  const parsed = new Date(value); return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
};
export function immutable<T>(value: T): T {
  if (value !== null && typeof value === 'object') { for (const child of Object.values(value)) immutable(child); Object.freeze(value); }
  return value;
}
function metricFromDecimal<T extends number>(value: string): WorkoutResult<T> {
  if (typeof value !== 'string' || value.length > 32 || !/^(?:0|[1-9]\d*)(?:\.\d{1,3})?$/.test(value)) return failure('invalidValue');
  const [whole, fraction = ''] = value.split('.');
  const units = Number(whole + fraction.padEnd(3, '0'));
  return isMetricInteger(units) ? success(units as T) : failure('invalidValue');
}
function metricToDecimal(value: number): WorkoutResult<string> {
  if (!isMetricInteger(value)) return failure('invalidValue');
  const fraction = String(value % 1000).padStart(3, '0').replace(/0+$/, '');
  return success(`${Math.floor(value / 1000)}${fraction ? '.' + fraction : ''}`);
}
export const weightFromKilograms = (value: string) => metricFromDecimal<WeightGrams>(value);
export const durationFromSeconds = (value: string) => metricFromDecimal<DurationMilliseconds>(value);
export const distanceFromMeters = (value: string) => metricFromDecimal<DistanceMillimeters>(value);
export const weightToKilograms = (value: WeightGrams) => metricToDecimal(value);
export const durationToSeconds = (value: DurationMilliseconds) => metricToDecimal(value);
export const distanceToMeters = (value: DistanceMillimeters) => metricToDecimal(value);

const targetKeys = ['targetReps', 'targetWeight', 'targetDuration', 'targetDistance'] as const;
const measurementKeys = ['reps', 'weight', 'duration', 'distance'] as const;
export function parsePlannedSet(value: unknown, tracking?: ExerciseTrackingType): WorkoutResult<PlannedSet> {
  if (tracking !== undefined && !trackingTypes.includes(tracking)) return failure('invalidSet', 'trackingType');
  if (!isRecord(value) || !hasOnlyKeys(value, ['id', 'order', ...targetKeys]) || !isWorkoutId(value.id) || !isMetricInteger(value.order)) return failure('invalidSet');
  for (const key of targetKeys) if (value[key] !== undefined && !isMetricInteger(value[key])) return failure('invalidSet', key);
  if (tracking && (tracking === 'duration' ? value.targetReps !== undefined : value.targetDuration !== undefined || value.targetDistance !== undefined)) return failure('invalidSet', 'trackingType');
  return success(immutable({ id: value.id, order: value.order,
    ...(value.targetReps !== undefined ? { targetReps: value.targetReps as number } : {}),
    ...(value.targetWeight !== undefined ? { targetWeight: value.targetWeight as WeightGrams } : {}),
    ...(value.targetDuration !== undefined ? { targetDuration: value.targetDuration as DurationMilliseconds } : {}),
    ...(value.targetDistance !== undefined ? { targetDistance: value.targetDistance as DistanceMillimeters } : {}),
  }));
}
export function parseCompletedSet(value: unknown, tracking: ExerciseTrackingType): WorkoutResult<CompletedSet> {
  if (!trackingTypes.includes(tracking)) return failure('invalidSet', 'trackingType');
  if (!isRecord(value) || !hasOnlyKeys(value, ['id', 'order', 'completedAt', ...measurementKeys]) || !isWorkoutId(value.id) || !isMetricInteger(value.order)) return failure('invalidSet');
  for (const key of measurementKeys) if (value[key] !== undefined && !isMetricInteger(value[key])) return failure('invalidSet', key);
  if (value.completedAt !== undefined && !isWorkoutTimestamp(value.completedAt)) return failure('invalidTimestamp', 'completedAt');
  if (tracking === 'duration') {
    if (value.reps !== undefined || (value.duration === undefined && value.distance === undefined)) return failure('invalidSet', 'trackingType');
  } else if (value.reps === undefined || value.duration !== undefined || value.distance !== undefined) return failure('invalidSet', 'trackingType');
  return success(immutable({ id: value.id, order: value.order,
    ...(value.reps !== undefined ? { reps: value.reps as number } : {}), ...(value.weight !== undefined ? { weight: value.weight as WeightGrams } : {}),
    ...(value.duration !== undefined ? { duration: value.duration as DurationMilliseconds } : {}), ...(value.distance !== undefined ? { distance: value.distance as DistanceMillimeters } : {}),
    ...(value.completedAt !== undefined ? { completedAt: value.completedAt as string } : {}),
  }));
}
/** Parsers require contiguous zero-based order and never silently sort, repair or discard data. */
function ordered<T extends { id: string; order: number }>(values: unknown, max: number, ids: Set<string>, parse: (value: unknown) => WorkoutResult<T>): WorkoutResult<readonly T[]> {
  if (!Array.isArray(values)) return failure('invalidOrder');
  if (values.length > max) return failure('limitExceeded');
  const output: T[] = [];
  for (let index = 0; index < values.length; index++) {
    const item = parse(values[index]); if (!item.ok) return item;
    if (item.value.order !== index) return failure('invalidOrder');
    if (ids.has(item.value.id)) return failure('duplicateId');
    ids.add(item.value.id); output.push(item.value);
  }
  return success(immutable(output));
}
export function parseWorkoutTemplate(value: unknown): WorkoutResult<WorkoutTemplate> {
  if (!isRecord(value) || !hasOnlyKeys(value, ['id', 'name', 'description', 'exercises', 'createdAt', 'updatedAt']) || !isWorkoutId(value.id)
    || !isWorkoutText(value.name, workoutLimits.name) || (value.description !== undefined && !isWorkoutDescription(value.description))) return failure('invalidTemplate');
  if (!isWorkoutTimestamp(value.createdAt) || !isWorkoutTimestamp(value.updatedAt) || value.updatedAt < value.createdAt) return failure('invalidTimestamp');
  const ids = new Set([value.id]);
  const exercises = ordered<WorkoutTemplateExercise>(value.exercises, workoutLimits.exercises, ids, entry => {
    if (!isRecord(entry) || !hasOnlyKeys(entry, ['id', 'exerciseId', 'order', 'plannedSets', 'notes']) || !isWorkoutId(entry.id) || !parseExerciseId(entry.exerciseId)
      || !isMetricInteger(entry.order) || (entry.notes !== undefined && !isWorkoutText(entry.notes))) return failure('invalidTemplate', 'exercises');
    const sets = ordered(entry.plannedSets, workoutLimits.sets, ids, set => parsePlannedSet(set)); if (!sets.ok) return sets;
    return success(immutable({ id: entry.id, exerciseId: entry.exerciseId as ExerciseId, order: entry.order, plannedSets: sets.value, ...(entry.notes !== undefined ? { notes: entry.notes as string } : {}) }));
  });
  if (!exercises.ok) return exercises;
  return success(immutable({ id: value.id, name: value.name, ...(value.description !== undefined ? { description: value.description as string } : {}), exercises: exercises.value, createdAt: value.createdAt, updatedAt: value.updatedAt }));
}
export function parseWorkoutSession(value: unknown): WorkoutResult<WorkoutSession> {
  if (!isRecord(value) || !hasOnlyKeys(value, ['id', 'templateId', 'startedAt', 'completedAt', 'status', 'exercises']) || !isWorkoutId(value.id)
    || (value.templateId !== undefined && (!isWorkoutId(value.templateId) || value.templateId === value.id)) || !['inProgress', 'completed', 'cancelled'].includes(value.status as string)) return failure('invalidSession');
  if (!isWorkoutTimestamp(value.startedAt) || (value.completedAt !== undefined && !isWorkoutTimestamp(value.completedAt))) return failure('invalidTimestamp');
  if (value.status === 'completed' ? value.completedAt === undefined || (value.completedAt as string) < value.startedAt : value.completedAt !== undefined) return failure('invalidTransition');
  const ids = new Set([value.id]), startedAt = value.startedAt, endedAt = value.completedAt as string | undefined;
  const exercises = ordered<WorkoutSessionExercise>(value.exercises, workoutLimits.exercises, ids, entry => {
    if (!isRecord(entry) || !hasOnlyKeys(entry, ['id', 'exerciseId', 'order', 'sets', 'notes', 'trackingType', 'plannedSets']) || !isWorkoutId(entry.id)
      || !parseExerciseId(entry.exerciseId) || !isMetricInteger(entry.order) || !trackingTypes.includes(entry.trackingType as ExerciseTrackingType)
      || (entry.notes !== undefined && !isWorkoutText(entry.notes))) return failure('invalidSession', 'exercises');
    const tracking = entry.trackingType as ExerciseTrackingType;
    const planned = ordered(entry.plannedSets, workoutLimits.sets, ids, set => parsePlannedSet(set, tracking)); if (!planned.ok) return planned;
    const sets = ordered(entry.sets, workoutLimits.sets, ids, set => parseCompletedSet(set, tracking)); if (!sets.ok) return sets;
    if (sets.value.some(set => set.completedAt !== undefined && (set.completedAt < startedAt || (endedAt !== undefined && set.completedAt > endedAt)))) return failure('invalidTimestamp', 'sets.completedAt');
    return success(immutable({ id: entry.id, exerciseId: entry.exerciseId as ExerciseId, order: entry.order, sets: sets.value, plannedSets: planned.value, trackingType: tracking, ...(entry.notes !== undefined ? { notes: entry.notes as string } : {}) }));
  });
  if (!exercises.ok) return exercises;
  if (value.status === 'completed' && !exercises.value.some(entry => entry.sets.length > 0)) return failure('invalidSession', 'emptyCompletion');
  return success(immutable({ id: value.id, ...(value.templateId !== undefined ? { templateId: value.templateId as string } : {}), startedAt,
    ...(endedAt !== undefined ? { completedAt: endedAt } : {}), status: value.status as WorkoutSessionStatus, exercises: exercises.value }));
}
