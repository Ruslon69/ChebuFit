import { failure, hasOnlyKeys, immutable, isRecord, isWorkoutId, isWorkoutTimestamp, parseWorkoutSession, success,
  type CompletedSet, type PlannedSetTargets, type WorkoutResult, type WorkoutSession } from './workout';
import type { WorkoutExerciseLookup } from './workoutOperations';
import { initializeWorkoutExecution } from './workoutExecution';

export type WorkoutRepeatPlan = Readonly<{
  sourceSessionId: string; sourceCompletedAt: string; sourceName: string | null; templateId: string | null; useCompletedSetsAsTargets: boolean;
  exercises: readonly Readonly<{
    exerciseId: WorkoutSession['exercises'][number]['exerciseId']; trackingType: WorkoutSession['exercises'][number]['trackingType']; order: number; notes: string | null;
    sets: readonly Readonly<{ sourceSetId: string; targets: PlannedSetTargets }>[];
  }>[];
}>;
export type WorkoutRepeatRequest = Readonly<{ sourceSessionId: string; requestId: string; useCompletedSetsAsTargets: boolean; confirmed: true }>;
export function parseWorkoutRepeatRequest(input: unknown): WorkoutResult<WorkoutRepeatRequest> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['sourceSessionId', 'requestId', 'useCompletedSetsAsTargets', 'confirmed'])) return failure('invalidValue', 'repeatRequest');
  if (input.confirmed !== true) return failure('invalidTransition', 'confirmationRequired');
  if (!isWorkoutId(input.sourceSessionId) || !isWorkoutId(input.requestId) || input.sourceSessionId === input.requestId) return failure('invalidId', 'repeatRequest');
  if (typeof input.useCompletedSetsAsTargets !== 'boolean') return failure('invalidValue', 'useCompletedSetsAsTargets');
  return success(immutable({ sourceSessionId: input.sourceSessionId, requestId: input.requestId, useCompletedSetsAsTargets: input.useCompletedSetsAsTargets, confirmed: true }));
}
export function prepareWorkoutRepeat(source: WorkoutSession, useCompletedSetsAsTargets = false): WorkoutResult<WorkoutRepeatPlan> {
  if (typeof useCompletedSetsAsTargets !== 'boolean') return failure('invalidValue', 'useCompletedSetsAsTargets');
  const parsed = parseWorkoutSession(source); if (!parsed.ok) return parsed;
  const session = parsed.value; if (session.status !== 'completed') return failure('invalidTransition', 'completedHistoryRequired');
  const targets = (set: CompletedSet): PlannedSetTargets => useCompletedSetsAsTargets ? {
    ...(set.reps !== undefined ? { targetReps: set.reps } : {}), ...(set.weight !== undefined ? { targetWeight: set.weight } : {}),
    ...(set.duration !== undefined ? { targetDuration: set.duration } : {}), ...(set.distance !== undefined ? { targetDistance: set.distance } : {}),
  } : {};
  return success(immutable({ sourceSessionId: session.id, sourceCompletedAt: session.completedAt!, sourceName: session.name ?? null,
    templateId: session.templateId ?? null, useCompletedSetsAsTargets,
    exercises: session.exercises.map(row => {
      const execution = session.execution?.exercises.find(e => e.exerciseInstanceId === row.id);
      const sets = execution ? execution.sets.filter(s => s.status === 'completed').map(s => row.sets.find(r => r.id === s.resultSetId)!) : row.sets;
      return { exerciseId: row.exerciseId, trackingType: row.trackingType, order: row.order, notes: row.notes ?? null, sets: sets.map(set => ({ sourceSetId: set.id, targets: targets(set) })) };
    }) }));
}
type RepeatIdentity = Readonly<{ id: string; startedAt: string; exerciseIds: readonly string[]; plannedSetIds: readonly (readonly string[])[]; useCompletedSetsAsTargets: boolean }>;
export function createRepeatedWorkoutSession(source: WorkoutSession, input: RepeatIdentity, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutSession> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'startedAt', 'exerciseIds', 'plannedSetIds', 'useCompletedSetsAsTargets'])) return failure('invalidValue', 'repeatIdentity');
  if (typeof input.useCompletedSetsAsTargets !== 'boolean') return failure('invalidValue', 'useCompletedSetsAsTargets');
  const planned = prepareWorkoutRepeat(source, input.useCompletedSetsAsTargets); if (!planned.ok) return planned;
  const plan = planned.value;
  if (!isWorkoutTimestamp(input.startedAt) || input.startedAt < plan.sourceCompletedAt) return failure('invalidTimestamp');
  if (!Array.isArray(input.exerciseIds) || input.exerciseIds.length !== plan.exercises.length || !Array.isArray(input.plannedSetIds)
    || input.plannedSetIds.length !== plan.exercises.length) return failure('invalidId', 'repeatIdentities');
  for (let i = 0; i < plan.exercises.length; i++) {
    const ids = input.plannedSetIds[i];
    if (!Array.isArray(ids) || ids.length !== plan.exercises[i].sets.length || Array.from(ids).some(id => !isWorkoutId(id))) return failure('invalidId', 'repeatIdentities');
  }
  const fresh = [input.id, ...input.exerciseIds, ...input.plannedSetIds.flat()];
  if (!fresh.every(isWorkoutId)) return failure('invalidId', 'repeatIdentities');
  const old = new Set([source.id, source.templateId, ...source.exercises.flatMap(e => [e.id, ...e.plannedSets.map(s => s.id), ...e.sets.map(s => s.id)]), ...source.execution?.exercises.flatMap(e => e.sets.map(s => s.id)) ?? []]);
  if (new Set(fresh).size !== fresh.length || fresh.some(id => old.has(id))) return failure('duplicateId', 'repeatIdentities');
  for (const row of plan.exercises) {
    const current = catalog.getById(row.exerciseId);
    if (!current || current.id !== row.exerciseId) return failure('unknownExercise', row.exerciseId);
    if (current.trackingType !== row.trackingType) return failure('conflict', 'trackingType');
  }
  const session = parseWorkoutSession({ id: input.id, ...(plan.sourceName !== null ? { name: plan.sourceName } : {}), ...(plan.templateId !== null ? { templateId: plan.templateId } : {}),
    startedAt: input.startedAt, status: 'inProgress', repeat: { schemaVersion: 1, sourceSessionId: plan.sourceSessionId, useCompletedSetsAsTargets: plan.useCompletedSetsAsTargets },
    exercises: plan.exercises.map((row, index) => ({ id: input.exerciseIds[index], exerciseId: row.exerciseId, order: row.order, trackingType: row.trackingType,
      ...(row.notes !== null ? { notes: row.notes } : {}), sets: [], plannedSets: row.sets.map((set, order) => ({ id: input.plannedSetIds[index][order], order, ...set.targets })) })) });
  return session.ok ? initializeWorkoutExecution(session.value) : session;
}
