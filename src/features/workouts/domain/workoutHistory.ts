import { parseExerciseId, type ExerciseId } from './exercise';
import { failure, hasOnlyKeys, immutable, isRecord, isWorkoutId, isWorkoutTimestamp, parseWorkoutSession, success, workoutLimits,
  type CompletedSet, type ExecutionSet, type WorkoutRepeatOrigin, type WorkoutResult, type WorkoutSession, type WorkoutTemplate } from './workout';
import type { WorkoutExerciseLookup } from './workoutOperations';
import { recordedExternalLoadVolume, type RecordedExternalLoadVolume } from './workoutMetrics';

export type WorkoutHistoryQuery = Readonly<{
  order?: 'newestFirst' | 'oldestFirst'; status?: 'completed' | 'cancelled' | 'allTerminal';
  /** Inclusive UTC dates (YYYY-MM-DD) or canonical UTC instants; compares session start. */
  from?: string; to?: string; exerciseId?: ExerciseId; templateId?: string;
}>;
export type NormalizedHistoryQuery = WorkoutHistoryQuery & Readonly<{ order: 'newestFirst' | 'oldestFirst'; status: 'completed' | 'cancelled' | 'allTerminal' }>;

function dateBound(value: unknown, end: boolean): string | null {
  if (isWorkoutTimestamp(value)) return value;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const instant = value + (end ? 'T23:59:59.999Z' : 'T00:00:00.000Z');
  return isWorkoutTimestamp(instant) ? instant : null;
}
export function parseWorkoutHistoryQuery(input: unknown = {}): WorkoutResult<NormalizedHistoryQuery> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['order', 'status', 'from', 'to', 'exerciseId', 'templateId'])
    || input.order !== undefined && !['newestFirst', 'oldestFirst'].includes(input.order as string)
    || input.status !== undefined && !['completed', 'cancelled', 'allTerminal'].includes(input.status as string)) return failure('invalidValue', 'historyQuery');
  if (input.exerciseId !== undefined && !parseExerciseId(input.exerciseId) || input.templateId !== undefined && !isWorkoutId(input.templateId)) return failure('invalidId', 'historyQuery');
  const from = input.from === undefined ? undefined : dateBound(input.from, false), to = input.to === undefined ? undefined : dateBound(input.to, true);
  if (from === null || to === null) return failure('invalidTimestamp', 'historyQuery');
  if (from && to && from > to) return failure('invalidValue', 'dateRange');
  return success(immutable({ order: (input.order ?? 'newestFirst') as NormalizedHistoryQuery['order'], status: (input.status ?? 'completed') as NormalizedHistoryQuery['status'],
    ...(from ? { from } : {}), ...(to ? { to } : {}), ...(input.exerciseId !== undefined ? { exerciseId: input.exerciseId as ExerciseId } : {}), ...(input.templateId !== undefined ? { templateId: input.templateId as string } : {}) }));
}

/** Validate all input before filtering: corrupt/unselected records are never silently dropped. */
export function validatedHistorySessions(input: readonly WorkoutSession[]): WorkoutResult<readonly WorkoutSession[]> {
  if (!Array.isArray(input)) return failure('corruptData', 'sessions');
  if (input.length > workoutLimits.sessions) return failure('limitExceeded', 'sessions');
  const ids = new Set<string>(), sessions: WorkoutSession[] = [];
  for (let index = 0; index < input.length; index++) {
    const parsed = parseWorkoutSession(input[index]);
    if (!parsed.ok) return failure(parsed.error === 'unsupportedSchema' ? 'unsupportedSchema' : 'corruptData', `sessions.${index}${parsed.path ? '.' + parsed.path : ''}`);
    if (ids.has(parsed.value.id)) return failure('corruptData', 'sessions.duplicateId');
    ids.add(parsed.value.id); sessions.push(parsed.value);
  }
  return success(immutable(sessions));
}
export function selectWorkoutHistory(sessions: readonly WorkoutSession[], query: WorkoutHistoryQuery = {}): WorkoutResult<readonly WorkoutSession[]> {
  const parsed = parseWorkoutHistoryQuery(query); if (!parsed.ok) return parsed;
  const validated = validatedHistorySessions(sessions); if (!validated.ok) return validated;
  const q = parsed.value, compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
  const selected = validated.value.filter(s => s.status !== 'inProgress' && (q.status === 'allTerminal' || s.status === q.status)
    && (!q.from || s.startedAt >= q.from) && (!q.to || s.startedAt <= q.to) && (!q.templateId || s.templateId === q.templateId)
    && (!q.exerciseId || s.exercises.some(e => e.exerciseId === q.exerciseId)));
  selected.sort((a, b) => (q.order === 'newestFirst' ? compare(b.startedAt, a.startedAt) : compare(a.startedAt, b.startedAt)) || compare(a.id, b.id));
  return success(immutable(selected));
}

export type WorkoutHistorySummary = Readonly<{
  id: string; name: string | null; templateId: string | null; currentTemplateName: string | null; templateAvailable: boolean;
  status: 'completed' | 'cancelled'; startedAt: string; completedAt: string | null; cancelledAt: string | null; durationMs: number | null;
  performedExerciseCount: number; completedSetCount: number; skippedSetCount: number | null; unresolvedSetCount: number | null;
  executionCoverage: 'tracked' | 'legacyUnlinked'; externalLoadVolume: RecordedExternalLoadVolume;
  repeatOrigin: WorkoutRepeatOrigin | null;
}>;
export type WorkoutHistoryExercise = Readonly<{
  id: string; exerciseId: ExerciseId; order: number; trackingType: WorkoutSession['exercises'][number]['trackingType']; notes: string | null;
  currentCatalogName: string | null; catalogAvailable: boolean; catalogTrackingChanged: boolean;
  performed: boolean; completedSets: readonly CompletedSet[];
  executionSets: readonly ExecutionSet[] | null;
  skippedSets: readonly Readonly<{ id: string; order: number; source: 'planned' | 'extra'; skippedAt: string }>[] | null;
  unresolvedSetCount: number | null;
}>;
export type WorkoutHistoryDetails = WorkoutHistorySummary & Readonly<{ exercises: readonly WorkoutHistoryExercise[] }>;

export function workoutHistorySummary(session: WorkoutSession, templates: readonly WorkoutTemplate[] = []): WorkoutResult<WorkoutHistorySummary> {
  const parsed = validatedHistorySessions([session]); if (!parsed.ok) return parsed;
  const s = parsed.value[0]; if (s.status === 'inProgress') return failure('notFound', 'historySession');
  const ended = s.completedAt ?? s.cancelledAt, slots = s.execution?.exercises.flatMap(e => e.sets), template = templates.find(t => t.id === s.templateId);
  return success(immutable({ id: s.id, name: s.name ?? null, templateId: s.templateId ?? null, currentTemplateName: template?.name ?? null, templateAvailable: !!template,
    status: s.status, startedAt: s.startedAt, completedAt: s.completedAt ?? null, cancelledAt: s.cancelledAt ?? null,
    durationMs: ended ? Date.parse(ended) - Date.parse(s.startedAt) : null,
    performedExerciseCount: s.exercises.filter(e => e.sets.length > 0).length, completedSetCount: s.exercises.reduce((n, e) => n + e.sets.length, 0),
    skippedSetCount: slots ? slots.filter(s => s.status === 'skipped').length : null, unresolvedSetCount: slots ? slots.filter(s => s.status === 'pending').length : null,
    executionCoverage: s.execution ? 'tracked' : 'legacyUnlinked', externalLoadVolume: recordedExternalLoadVolume(s.exercises.flatMap(e => e.sets)), repeatOrigin: s.repeat ?? null }));
}
export function workoutHistoryDetails(session: WorkoutSession, catalog: WorkoutExerciseLookup, templates: readonly WorkoutTemplate[] = []): WorkoutResult<WorkoutHistoryDetails> {
  const parsed = validatedHistorySessions([session]); if (!parsed.ok) return parsed;
  const s = parsed.value[0], summary = workoutHistorySummary(s, templates); if (!summary.ok) return summary;
  return success(immutable({ ...summary.value, exercises: s.exercises.map(e => {
    const lookup = catalog.getById(e.exerciseId), current = lookup?.id === e.exerciseId ? lookup : null, slots = s.execution?.exercises.find(row => row.exerciseInstanceId === e.id)?.sets;
    return { id: e.id, exerciseId: e.exerciseId, order: e.order, trackingType: e.trackingType, notes: e.notes ?? null,
      currentCatalogName: current?.content.ru.name ?? null, catalogAvailable: !!current, catalogTrackingChanged: !!current && current.trackingType !== e.trackingType,
      performed: e.sets.length > 0, completedSets: e.sets, executionSets: slots ?? null,
      skippedSets: slots ? slots.filter(slot => slot.status === 'skipped').map(slot => ({ id: slot.id, order: slot.order, source: slot.source, skippedAt: slot.skippedAt! })) : null,
      unresolvedSetCount: slots ? slots.filter(slot => slot.status === 'pending').length : null };
  }) }));
}
