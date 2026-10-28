import type { ExerciseCatalogRepository } from '../application/ExerciseCatalogRepository';
import { failure, hasOnlyKeys, isRecord, isWorkoutTimestamp, parseCompletedSet, parsePlannedSet, parseWorkoutSession, parseWorkoutTemplate, success,
  type CompletedSet, type PlannedSet, type PlannedSetTargets, type SetMeasurements, type WorkoutResult, type WorkoutSession, type WorkoutSessionExercise, type WorkoutTemplate, type WorkoutTemplateExercise } from './workout';

export type WorkoutExerciseLookup = Pick<ExerciseCatalogRepository, 'getById'>;
export function validateTemplateExercises(value: unknown, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutTemplate> {
  const template = parseWorkoutTemplate(value); if (!template.ok) return template;
  for (const entry of template.value.exercises) {
    const exercise = catalog.getById(entry.exerciseId);
    if (!exercise || exercise.id !== entry.exerciseId) return failure('unknownExercise', entry.exerciseId);
    for (const set of entry.plannedSets) { const parsed = parsePlannedSet(set, exercise.trackingType); if (!parsed.ok) return parsed; }
  }
  return template;
}
export function createWorkoutTemplate(input: { id: string; name: string; description?: string; createdAt: string }): WorkoutResult<WorkoutTemplate> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'name', 'description', 'createdAt'])) return failure('invalidTemplate');
  return parseWorkoutTemplate({ ...input, updatedAt: input.createdAt, exercises: [] });
}
function changeTemplate(template: WorkoutTemplate, now: string, edit: (current: WorkoutTemplate) => WorkoutResult<WorkoutTemplate>): WorkoutResult<WorkoutTemplate> {
  const current = parseWorkoutTemplate(template); if (!current.ok) return current;
  if (!isWorkoutTimestamp(now) || now < current.value.updatedAt) return failure('invalidTimestamp');
  const next = edit(current.value); return next.ok ? parseWorkoutTemplate({ ...next.value, updatedAt: now }) : next;
}
export const renameWorkoutTemplate = (template: WorkoutTemplate, name: string, now: string) => changeTemplate(template, now, current => success({ ...current, name }));
type ExerciseInput = Omit<WorkoutTemplateExercise, 'order' | 'plannedSets'> & Readonly<{ plannedSets?: readonly PlannedSet[] }>;
export function addTemplateExercise(template: WorkoutTemplate, input: ExerciseInput, now: string, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutTemplate> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'exerciseId', 'plannedSets', 'notes'])) return failure('invalidTemplate');
  const changed = changeTemplate(template, now, current => success({ ...current, exercises: [...current.exercises, { ...input, order: current.exercises.length, plannedSets: input.plannedSets ?? [] }] }));
  return changed.ok ? validateTemplateExercises(changed.value, catalog) : changed;
}
export const removeTemplateExercise = (template: WorkoutTemplate, id: string, now: string) => changeTemplate(template, now, current => {
  if (!current.exercises.some(entry => entry.id === id)) return failure('notFound');
  return success({ ...current, exercises: current.exercises.filter(entry => entry.id !== id).map((entry, order) => ({ ...entry, order })) });
});
function reordered<T extends { id: string; order: number }>(items: readonly T[], ids: readonly string[]): WorkoutResult<readonly T[]> {
  if (!Array.isArray(ids) || ids.length !== items.length || new Set(ids).size !== ids.length || ids.some(id => !items.some(item => item.id === id))) return failure('invalidOrder');
  return success(ids.map((id, order) => ({ ...items.find(item => item.id === id)!, order })));
}
export const reorderTemplateExercises = (template: WorkoutTemplate, ids: readonly string[], now: string) => changeTemplate(template, now, current => {
  const entries = reordered(current.exercises, ids); return entries.ok ? success({ ...current, exercises: entries.value }) : entries;
});
function changePlannedSets(template: WorkoutTemplate, exerciseInstanceId: string, now: string, edit: (sets: readonly PlannedSet[]) => WorkoutResult<readonly PlannedSet[]>, catalog?: WorkoutExerciseLookup): WorkoutResult<WorkoutTemplate> {
  const changed = changeTemplate(template, now, current => {
    const entry = current.exercises.find(item => item.id === exerciseInstanceId); if (!entry) return failure('notFound');
    const sets = edit(entry.plannedSets); if (!sets.ok) return sets;
    return success({ ...current, exercises: current.exercises.map(item => item.id === exerciseInstanceId ? { ...item, plannedSets: sets.value } : item) });
  });
  return changed.ok && catalog ? validateTemplateExercises(changed.value, catalog) : changed;
}
export function addPlannedSet(template: WorkoutTemplate, exerciseInstanceId: string, input: Omit<PlannedSet, 'order'>, now: string, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutTemplate> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'targetReps', 'targetWeight', 'targetDuration', 'targetDistance'])) return failure('invalidSet');
  return changePlannedSets(template, exerciseInstanceId, now, sets => {
    const set = parsePlannedSet({ ...input, order: sets.length }); return set.ok ? success([...sets, set.value]) : set;
  }, catalog);
}
export const removePlannedSet = (template: WorkoutTemplate, exerciseInstanceId: string, setId: string, now: string) => changePlannedSets(template, exerciseInstanceId, now, sets =>
  sets.some(set => set.id === setId) ? success(sets.filter(set => set.id !== setId).map((set, order) => ({ ...set, order }))) : failure('notFound'));
export function updatePlannedSet(template: WorkoutTemplate, exerciseInstanceId: string, setId: string, patch: PlannedSetTargets, now: string, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutTemplate> {
  if (!isRecord(patch) || !hasOnlyKeys(patch, ['targetReps', 'targetWeight', 'targetDuration', 'targetDistance'])) return failure('invalidSet');
  return changePlannedSets(template, exerciseInstanceId, now, sets => sets.some(set => set.id === setId)
    ? success(sets.map(set => set.id === setId ? { ...set, ...patch } : set)) : failure('notFound'), catalog);
}

export function startWorkoutSession(input: { id: string; startedAt: string; template?: WorkoutTemplate; exerciseIds?: readonly string[] }, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutSession> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'startedAt', 'template', 'exerciseIds'])) return failure('invalidSession');
  const template = input.template === undefined ? undefined : validateTemplateExercises(input.template, catalog); if (template && !template.ok) return template;
  const source = template?.ok ? template.value.exercises : [], ids = input.exerciseIds ?? [];
  if (!Array.isArray(ids) || ids.length !== source.length) return failure('invalidId', 'exerciseIds');
  return parseWorkoutSession({ id: input.id, startedAt: input.startedAt, status: 'inProgress', ...(template?.ok ? { templateId: template.value.id } : {}),
    exercises: source.map((entry, order) => ({ id: ids[order], exerciseId: entry.exerciseId, order, notes: entry.notes, plannedSets: entry.plannedSets,
      trackingType: catalog.getById(entry.exerciseId)!.trackingType, sets: [] })) });
}
function changeSession(session: WorkoutSession, edit: (current: WorkoutSession) => WorkoutResult<WorkoutSession>): WorkoutResult<WorkoutSession> {
  const current = parseWorkoutSession(session); if (!current.ok) return current;
  if (current.value.status !== 'inProgress') return failure('invalidTransition');
  const next = edit(current.value); return next.ok ? parseWorkoutSession(next.value) : next;
}
/** Ad-hoc sessions can start empty and receive canonical exercises without a template. */
export function addSessionExercise(session: WorkoutSession, input: ExerciseInput, catalog: WorkoutExerciseLookup): WorkoutResult<WorkoutSession> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'exerciseId', 'plannedSets', 'notes'])) return failure('invalidSession');
  const exercise = catalog.getById(input.exerciseId); if (!exercise || exercise.id !== input.exerciseId) return failure('unknownExercise');
  return changeSession(session, current => success({ ...current, exercises: [...current.exercises, { ...input, order: current.exercises.length,
    plannedSets: input.plannedSets ?? [], trackingType: exercise.trackingType, sets: [] }] }));
}
export const removeSessionExercise = (session: WorkoutSession, id: string) => changeSession(session, current => current.exercises.some(entry => entry.id === id)
  ? success({ ...current, exercises: current.exercises.filter(entry => entry.id !== id).map((entry, order) => ({ ...entry, order })) }) : failure('notFound'));
export const reorderSessionExercises = (session: WorkoutSession, ids: readonly string[]) => changeSession(session, current => {
  const entries = reordered(current.exercises, ids); return entries.ok ? success({ ...current, exercises: entries.value }) : entries;
});
function changeSets(session: WorkoutSession, exerciseInstanceId: string, edit: (entry: WorkoutSessionExercise) => WorkoutResult<readonly CompletedSet[]>): WorkoutResult<WorkoutSession> {
  return changeSession(session, current => {
    const entry = current.exercises.find(item => item.id === exerciseInstanceId); if (!entry) return failure('notFound');
    const sets = edit(entry); if (!sets.ok) return sets;
    return success({ ...current, exercises: current.exercises.map(item => item.id === exerciseInstanceId ? { ...item, sets: sets.value } : item) });
  });
}
export function recordCompletedSet(session: WorkoutSession, exerciseInstanceId: string, input: Omit<CompletedSet, 'order'>): WorkoutResult<WorkoutSession> {
  if (!isRecord(input) || !hasOnlyKeys(input, ['id', 'reps', 'weight', 'duration', 'distance', 'completedAt'])) return failure('invalidSet');
  return changeSets(session, exerciseInstanceId, entry => {
    const set = parseCompletedSet({ ...input, order: entry.sets.length }, entry.trackingType); return set.ok ? success([...entry.sets, set.value]) : set;
  });
}
export function editCompletedSet(session: WorkoutSession, exerciseInstanceId: string, setId: string, patch: SetMeasurements): WorkoutResult<WorkoutSession> {
  if (!isRecord(patch) || !hasOnlyKeys(patch, ['reps', 'weight', 'duration', 'distance', 'completedAt'])) return failure('invalidSet');
  return changeSets(session, exerciseInstanceId, entry => entry.sets.some(set => set.id === setId)
    ? success(entry.sets.map(set => set.id === setId ? { ...set, ...patch } : set)) : failure('notFound'));
}
export const finishWorkoutSession = (session: WorkoutSession, completedAt: string) => changeSession(session, current => success({ ...current, status: 'completed', completedAt }));
export const cancelWorkoutSession = (session: WorkoutSession) => changeSession(session, current => success({ ...current, status: 'cancelled' }));
