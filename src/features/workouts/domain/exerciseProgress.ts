import { parseExerciseId, trackingTypes, type ExerciseId, type ExerciseTrackingType } from './exercise';
import { failure, hasOnlyKeys, immutable, isRecord, success, type CompletedSet, type WorkoutResult, type WorkoutSession } from './workout';
import { parseWorkoutHistoryQuery, selectWorkoutHistory, type WorkoutHistoryQuery, type WorkoutHistoryDetails } from './workoutHistory';
import { exactMetricSum, recordedExternalLoadVolume, type RecordedExternalLoadVolume } from './workoutMetrics';

export type ExerciseProgressQuery = Readonly<{
  from?: string; to?: string; templateId?: string;
  /** Explicit movement-specific meaning; absent means no duration/distance PR. */
  durationRecord?: 'higherIsBetter'; distanceRecord?: 'higherIsBetter';
}>;
export type ExerciseSetReference = Readonly<{
  sessionId: string; exerciseInstanceId: string; setId: string; exerciseOrder: number; setOrder: number;
  sessionStartedAt: string; sessionCompletedAt: string; recordedAt: string | null;
}>;
export type PersonalRecord<T extends number | string> = Readonly<{
  value: T; unit: 'g' | 'repetitions' | 'gram-repetitions' | 'ms' | 'mm'; firstAchieved: ExerciseSetReference; matchingSetCount: number;
}>;
export type RecordedWeightPoint = Readonly<{ weightGrams: number; source: ExerciseSetReference }>;
export type ExerciseProgressGroup = Readonly<{
  trackingType: ExerciseTrackingType; totalCompletedSets: number; totalRepetitions: string | null; totalDurationMs: string | null; totalDistanceMm: string | null;
  lastRecordedWeight: RecordedWeightPoint | null; maximumRecordedWeight: number | null; maximumRepetitions: number | null;
  frequency: Readonly<{ completedWorkouts: number; activeUtcDates: number; byUtcDate: readonly Readonly<{ date: string; workouts: number }>[] }>;
  weightProgression: readonly RecordedWeightPoint[]; externalLoadVolume: RecordedExternalLoadVolume;
  personalRecords: Readonly<{
    highestRecordedWeight: PersonalRecord<number> | null; highestRepetitions: PersonalRecord<number> | null;
    highestSetExternalLoadVolume: PersonalRecord<string> | null; longestDuration: PersonalRecord<number> | null; longestDistance: PersonalRecord<number> | null;
    higherIsBetter: Readonly<{ duration: boolean; distance: boolean }>;
  }>;
}>;
export type ExerciseProgress = Readonly<{ exerciseId: ExerciseId; groups: readonly ExerciseProgressGroup[] }>;
type Point = { set: CompletedSet; source: ExerciseSetReference };
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function parseExerciseProgressQuery(query: unknown = {}): WorkoutResult<ExerciseProgressQuery> {
  if (!isRecord(query) || !hasOnlyKeys(query, ['from', 'to', 'templateId', 'durationRecord', 'distanceRecord'])
    || query.durationRecord !== undefined && query.durationRecord !== 'higherIsBetter'
    || query.distanceRecord !== undefined && query.distanceRecord !== 'higherIsBetter') return failure('invalidValue', 'progressQuery');
  const parsed = parseWorkoutHistoryQuery({ from: query.from, to: query.to, templateId: query.templateId }); if (!parsed.ok) return parsed;
  return success(immutable({ ...(parsed.value.from ? { from: parsed.value.from } : {}), ...(parsed.value.to ? { to: parsed.value.to } : {}), ...(parsed.value.templateId ? { templateId: parsed.value.templateId } : {}),
    ...(query.durationRecord !== undefined ? { durationRecord: 'higherIsBetter' as const } : {}), ...(query.distanceRecord !== undefined ? { distanceRecord: 'higherIsBetter' as const } : {}) }));
}

function record<T extends number | string>(points: readonly Point[], value: (point: Point) => T | undefined, unit: PersonalRecord<T>['unit'], larger: (a: T, b: T) => boolean): PersonalRecord<T> | null {
  let best: PersonalRecord<T> | null = null;
  for (const point of points) {
    const measured = value(point); if (measured === undefined) continue;
    if (!best || larger(measured, best.value)) best = { value: measured, unit, firstAchieved: point.source, matchingSetCount: 1 };
    else if (measured === best.value) best = { value: best.value, unit: best.unit, firstAchieved: best.firstAchieved, matchingSetCount: best.matchingSetCount + 1 };
  }
  return best;
}
export function calculateExerciseProgress(sessions: readonly WorkoutSession[], exerciseId: ExerciseId, query: ExerciseProgressQuery = {}): WorkoutResult<ExerciseProgress> {
  if (!parseExerciseId(exerciseId)) return failure('invalidId', 'exerciseId');
  const options = parseExerciseProgressQuery(query); if (!options.ok) return options; query = options.value;
  const filters: WorkoutHistoryQuery = { from: query.from, to: query.to, templateId: query.templateId, exerciseId, order: 'oldestFirst', status: 'completed' };
  const selected = selectWorkoutHistory(sessions, filters); if (!selected.ok) return selected;
  return aggregateProgress(selected.value, exerciseId, query);
}

/** Reuse the validated, completed rows that already supply the dashboard chart. */
export function progressFromHistoryDetails(details: readonly WorkoutHistoryDetails[], exerciseId: ExerciseId) {
  if (!parseExerciseId(exerciseId)) return failure('invalidId', 'exerciseId');
  return aggregateProgress(details, exerciseId, {});
}

function aggregateProgress(sessions: readonly (WorkoutSession | WorkoutHistoryDetails)[], exerciseId: ExerciseId, query: ExerciseProgressQuery): WorkoutResult<ExerciseProgress> {
  const groups: ExerciseProgressGroup[] = [];
  for (const trackingType of trackingTypes) {
    const points: Point[] = []; let hasRows = false;
    for (const session of sessions) for (const row of session.exercises) {
      if (session.status !== 'completed' || row.exerciseId !== exerciseId || row.trackingType !== trackingType) continue;
      hasRows = true;
      const sets = 'completedSets' in row ? row.completedSets : row.sets;
      for (const set of sets) points.push({ set, source: { sessionId: session.id, exerciseInstanceId: row.id, setId: set.id,
        exerciseOrder: row.order, setOrder: set.order, sessionStartedAt: session.startedAt, sessionCompletedAt: session.completedAt!, recordedAt: set.completedAt ?? null } });
    }
    if (!hasRows) continue;
    // Legacy sets retain a null recordedAt; session completion is only the deterministic sort fallback.
    points.sort((a, b) => compare(a.source.recordedAt ?? a.source.sessionCompletedAt, b.source.recordedAt ?? b.source.sessionCompletedAt)
      || compare(a.source.sessionStartedAt, b.source.sessionStartedAt) || compare(a.source.sessionId, b.source.sessionId)
      || a.source.exerciseOrder - b.source.exerciseOrder || a.source.setOrder - b.source.setOrder || compare(a.source.setId, b.source.setId));
    const weights = points.filter(p => p.set.weight !== undefined).map(p => ({ weightGrams: p.set.weight!, source: p.source }));
    const highestRecordedWeight = record(points, p => p.set.weight, 'g', (a, b) => a > b), highestRepetitions = record(points, p => p.set.reps, 'repetitions', (a, b) => a > b);
    const highestSetExternalLoadVolume = record(points, p => p.set.weight !== undefined && p.set.reps !== undefined ? (BigInt(p.set.weight) * BigInt(p.set.reps)).toString() : undefined, 'gram-repetitions', (a, b) => BigInt(a) > BigInt(b));
    const higherIsBetter = { duration: trackingType === 'duration' && query.durationRecord === 'higherIsBetter', distance: trackingType === 'duration' && query.distanceRecord === 'higherIsBetter' };
    const days = new Map<string, Set<string>>(), workouts = new Set<string>();
    for (const point of points) { const date = point.source.sessionStartedAt.slice(0, 10), ids = days.get(date) ?? new Set<string>(); ids.add(point.source.sessionId); days.set(date, ids); workouts.add(point.source.sessionId); }
    groups.push({ trackingType, totalCompletedSets: points.length, totalRepetitions: exactMetricSum(points.map(p => p.set.reps)), totalDurationMs: exactMetricSum(points.map(p => p.set.duration)), totalDistanceMm: exactMetricSum(points.map(p => p.set.distance)),
      lastRecordedWeight: weights.at(-1) ?? null, maximumRecordedWeight: highestRecordedWeight?.value ?? null, maximumRepetitions: highestRepetitions?.value ?? null,
      frequency: { completedWorkouts: workouts.size, activeUtcDates: days.size, byUtcDate: [...days.entries()].sort(([a], [b]) => compare(a, b)).map(([date, ids]) => ({ date, workouts: ids.size })) },
      weightProgression: weights, externalLoadVolume: recordedExternalLoadVolume(points.map(p => p.set)),
      personalRecords: { highestRecordedWeight, highestRepetitions, highestSetExternalLoadVolume,
        longestDuration: higherIsBetter.duration ? record(points, p => p.set.duration, 'ms', (a, b) => a > b) : null,
        longestDistance: higherIsBetter.distance ? record(points, p => p.set.distance, 'mm', (a, b) => a > b) : null, higherIsBetter } });
  }
  return success(immutable({ exerciseId, groups }));
}
