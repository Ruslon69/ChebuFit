import { defaultRestDuration, failure, hasOnlyKeys, immutable, isMetricInteger, isRecord, isWorkoutId, isWorkoutTimestamp, maxRestDuration, parseWorkoutSession, success,
  type DurationMilliseconds, type ExecutionSet, type SetMeasurements, type WorkoutExecution, type WorkoutResult, type WorkoutSession } from './workout';
import { cancelWorkoutSession, editCompletedSet, finishWorkoutSession, recordCompletedSet, reorderSessionExercises } from './workoutOperations';
import { pauseRestTimer, resumeRestTimer, skipRestTimer, startRestTimer } from './restTimer';
export type ResultMeasurements = Omit<SetMeasurements, 'completedAt'>;
export type ActiveWorkoutCommand =
  | Readonly<{ type: 'completeSet'; exerciseInstanceId: string; slotId: string; measurements: ResultMeasurements; resultId?: string }>
  | Readonly<{ type: 'editResult'; exerciseInstanceId: string; slotId: string; measurements: ResultMeasurements }>
  | Readonly<{ type: 'skipSet'; exerciseInstanceId: string; slotId: string }>
  | Readonly<{ type: 'addExtraSet'; exerciseInstanceId: string; id: string }>
  | Readonly<{ type: 'reorderExercises'; ids: readonly string[] }>
  | Readonly<{ type: 'configureRest'; duration: DurationMilliseconds }>
  | Readonly<{ type: 'pauseRest'; timerId: string }>
  | Readonly<{ type: 'resumeRest'; timerId: string }>
  | Readonly<{ type: 'skipRest'; timerId: string }>
  | Readonly<{ type: 'complete'; skipPending?: true }>
  | Readonly<{ type: 'cancel'; confirmed: true }>;

/** Snapshot caller data before an asynchronous queue; never retain mutable form objects. */
export function parseActiveWorkoutCommand(value: unknown): WorkoutResult<ActiveWorkoutCommand> {
  if (!isRecord(value)) return failure('invalidValue', 'command');
  const type = value.type;
  if (type === 'complete' && hasOnlyKeys(value, ['type', 'skipPending']) && (value.skipPending === undefined || value.skipPending === true)) return success({ type, ...(value.skipPending === true ? { skipPending: true as const } : {}) });
  if (type === 'cancel' && hasOnlyKeys(value, ['type', 'confirmed'])) return value.confirmed === true ? success({ type, confirmed: true }) : failure('invalidTransition', 'confirmationRequired');
  if (type === 'configureRest' && hasOnlyKeys(value, ['type', 'duration']) && isMetricInteger(value.duration) && value.duration <= maxRestDuration) return success({ type, duration: value.duration as DurationMilliseconds });
  if (['pauseRest', 'resumeRest', 'skipRest'].includes(type as string) && hasOnlyKeys(value, ['type', 'timerId']) && isWorkoutId(value.timerId)) return success({ type: type as 'pauseRest' | 'resumeRest' | 'skipRest', timerId: value.timerId });
  if (type === 'reorderExercises' && hasOnlyKeys(value, ['type', 'ids']) && Array.isArray(value.ids) && value.ids.every(isWorkoutId)) return success(immutable({ type, ids: [...value.ids] as string[] }));
  if (type === 'addExtraSet' && hasOnlyKeys(value, ['type', 'exerciseInstanceId', 'id']) && isWorkoutId(value.exerciseInstanceId) && isWorkoutId(value.id)) return success({ type, exerciseInstanceId: value.exerciseInstanceId, id: value.id });
  if (['completeSet', 'editResult', 'skipSet'].includes(type as string) && isWorkoutId(value.exerciseInstanceId) && isWorkoutId(value.slotId)) {
    if (type === 'skipSet') return hasOnlyKeys(value, ['type', 'exerciseInstanceId', 'slotId']) ? success({ type, exerciseInstanceId: value.exerciseInstanceId, slotId: value.slotId }) : failure('invalidSet');
    if (!hasOnlyKeys(value, ['type', 'exerciseInstanceId', 'slotId', 'measurements', ...(type === 'completeSet' ? ['resultId'] : [])]) || !isRecord(value.measurements)
      || !hasOnlyKeys(value.measurements, ['reps', 'weight', 'duration', 'distance']) || value.resultId !== undefined && !isWorkoutId(value.resultId)) return failure('invalidSet');
    const measurements: Record<string, number> = {};
    for (const key of ['reps', 'weight', 'duration', 'distance']) { const number = value.measurements[key]; if (number !== undefined) { if (!isMetricInteger(number)) return failure('invalidSet', key); measurements[key] = number; } }
    return success(immutable({ type: type as 'completeSet' | 'editResult', exerciseInstanceId: value.exerciseInstanceId, slotId: value.slotId, measurements,
      ...(value.resultId !== undefined ? { resultId: value.resultId as string } : {}) }));
  }
  return failure('invalidValue', 'command');
}
export function initializeWorkoutExecution(session: WorkoutSession, restDuration: DurationMilliseconds = defaultRestDuration): WorkoutResult<WorkoutSession> {
  const parsed = parseWorkoutSession(session); if (!parsed.ok) return parsed;
  if (parsed.value.execution) return parsed;
  if (parsed.value.status !== 'inProgress') return failure('invalidTransition');
  // Legacy results have no plan linkage. Preserve them as completed extras rather than guessing.
  return parseWorkoutSession({ ...parsed.value, execution: { schemaVersion: 1, restDuration, timer: null, exercises: parsed.value.exercises.map(entry => ({ exerciseInstanceId: entry.id,
    sets: [...entry.plannedSets.map(set => ({ id: set.id, order: set.order, source: 'planned', status: 'pending' })), ...entry.sets.map((set, order) => ({ id: set.id, order: entry.plannedSets.length + order, source: 'extra', status: 'completed', resultSetId: set.id }))] })) } });
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const measurementsOf = (set: ResultMeasurements): ResultMeasurements => ({ ...(set.reps !== undefined ? { reps: set.reps } : {}), ...(set.weight !== undefined ? { weight: set.weight } : {}), ...(set.duration !== undefined ? { duration: set.duration } : {}), ...(set.distance !== undefined ? { distance: set.distance } : {}) });
export function nextWorkoutSet(session: WorkoutSession): Readonly<{ exerciseInstanceId: string; slotId: string }> | null {
  if (session.status !== 'inProgress') return null;
  for (const entry of session.execution?.exercises ?? []) { const set = entry.sets.find(slot => slot.status === 'pending'); if (set) return { exerciseInstanceId: entry.exerciseInstanceId, slotId: set.id }; }
  return null;
}
export function applyActiveWorkoutCommand(session: WorkoutSession, input: ActiveWorkoutCommand, at: string): WorkoutResult<WorkoutSession> {
  const parsed = parseWorkoutSession(session), command = parseActiveWorkoutCommand(input); if (!parsed.ok) return parsed; if (!command.ok) return command;
  const current = parsed.value, action = command.value, execution = current.execution;
  if (!execution) return failure('invalidTransition', 'executionRequired');
  if (!isWorkoutTimestamp(at)) return failure('invalidTimestamp');
  if (action.type === 'complete' && current.status === 'completed' || action.type === 'cancel' && current.status === 'cancelled') return success(current);
  if (current.status !== 'inProgress') return failure('invalidTransition');
  const last = [current.startedAt, ...current.exercises.flatMap(entry => entry.sets.map(set => set.completedAt ?? current.startedAt)), ...execution.exercises.flatMap(entry => entry.sets.map(set => set.skippedAt ?? current.startedAt)), execution.timer?.updatedAt ?? current.startedAt].sort().at(-1)!;
  if (at < last) return failure('invalidTimestamp');
  const { execution: _execution, ...plain } = current;
  const merged = (next: WorkoutSession, state: WorkoutExecution) => parseWorkoutSession({ ...next, execution: state });
  if (action.type === 'complete' || action.type === 'cancel') {
    if (action.type === 'complete' && nextWorkoutSet(current) && !action.skipPending) return failure('invalidTransition', 'pendingSets');
    const resolved = action.type === 'complete' && action.skipPending ? { ...execution, exercises: execution.exercises.map(entry => ({ ...entry, sets: entry.sets.map(set => set.status === 'pending' ? { ...set, status: 'skipped' as const, skippedAt: at } : set) })) } : execution;
    const next = action.type === 'complete' ? finishWorkoutSession(plain, at) : cancelWorkoutSession(plain); if (!next.ok) return next;
    const timer = execution.timer ? skipRestTimer(execution.timer, at) : success(null); if (!timer.ok) return timer;
    return merged(action.type === 'cancel' ? { ...next.value, cancelledAt: at } : next.value, { ...resolved, timer: timer.value });
  }
  if (action.type === 'configureRest') return merged(current, { ...execution, restDuration: action.duration });
  if (action.type === 'reorderExercises') {
    const next = reorderSessionExercises(plain, action.ids); if (!next.ok) return next;
    return merged(next.value, { ...execution, exercises: action.ids.map(id => execution.exercises.find(entry => entry.exerciseInstanceId === id)!) });
  }
  if (action.type === 'pauseRest' || action.type === 'resumeRest' || action.type === 'skipRest') {
    if (!execution.timer || execution.timer.id !== action.timerId) return failure('conflict', 'timerId');
    const timer = action.type === 'pauseRest' ? pauseRestTimer(execution.timer, at) : action.type === 'resumeRest' ? resumeRestTimer(execution.timer, at) : skipRestTimer(execution.timer, at);
    return timer.ok ? merged(current, { ...execution, timer: timer.value }) : timer;
  }
  const row = execution.exercises.find(entry => entry.exerciseInstanceId === action.exerciseInstanceId), original = current.exercises.find(entry => entry.id === action.exerciseInstanceId);
  if (!row || !original) return failure('notFound', 'exercise');
  const changeSlots = (sets: readonly ExecutionSet[], next = current, timer = execution.timer) => merged(next, { ...execution, timer, exercises: execution.exercises.map(entry => entry.exerciseInstanceId === row.exerciseInstanceId ? { ...entry, sets } : entry) });
  if (action.type === 'addExtraSet') {
    if (row.sets.some(set => set.id === action.id && set.source === 'extra')) return success(current);
    const reserved = [current.id, ...current.exercises.flatMap(entry => [entry.id, ...entry.plannedSets.map(set => set.id), ...entry.sets.map(set => set.id)]), ...execution.exercises.flatMap(entry => entry.sets.map(set => set.id))];
    if (reserved.includes(action.id)) return failure('duplicateId');
    return changeSlots([...row.sets, { id: action.id, order: row.sets.length, source: 'extra', status: 'pending' }]);
  }
  const slot = row.sets.find(set => set.id === action.slotId); if (!slot) return failure('notFound', 'set');
  if (action.type === 'skipSet') {
    if (slot.status === 'skipped') return success(current);
    if (slot.status !== 'pending') return failure('invalidTransition', 'recordedResult');
    return changeSlots(row.sets.map(set => set.id === slot.id ? { ...set, status: 'skipped', skippedAt: at } : set));
  }
  const result = original.sets.find(set => set.id === slot.resultSetId);
  if (slot.status === 'completed' && result && same(measurementsOf(result), action.measurements)) return success(current);
  if (action.type === 'editResult') {
    if (!result || slot.status !== 'completed') return failure('invalidTransition', 'resultRequired');
    const next = editCompletedSet(plain, original.id, result.id, { reps: undefined, weight: undefined, duration: undefined, distance: undefined, ...action.measurements });
    return next.ok ? merged(next.value, execution) : next;
  }
  if (slot.status !== 'pending') return failure('conflict', 'setAlreadyResolved');
  const id = slot.source === 'extra' ? slot.id : action.resultId; if (!isWorkoutId(id)) return failure('invalidId', 'resultId');
  const next = recordCompletedSet(plain, original.id, { ...action.measurements, id, completedAt: at }); if (!next.ok) return next;
  const timer = execution.restDuration === 0 ? success(null) : startRestTimer(id, execution.restDuration, at); if (!timer.ok) return timer;
  return changeSlots(row.sets.map(set => set.id === slot.id ? { ...set, status: 'completed', resultSetId: id } : set), next.value, timer.value);
}
