import { isRecord, isWorkoutId, isWorkoutTimestamp, type WorkoutSession } from '../domain/workout';
import { targetFields, type SetInputs, type TargetField } from '../model/workoutBuilder';
import type { ActiveSetForm } from './ActiveWorkoutUIController';

type Forms = Readonly<Record<string, ActiveSetForm>>;
type DraftSet = Readonly<{
  slotId: string; resultId: string | null; baseline: SetInputs; inputs: SetInputs;
}>;
export type WorkoutDraft = Readonly<{
  schemaVersion: 1; sessionId: string; startedAt: string; sets: readonly DraftSet[];
}>;
export type WorkoutDraftRepository = {
  load(): Promise<unknown>;
  save(value: WorkoutDraft | null): Promise<void>;
};

const fields: readonly TargetField[] = ['reps', 'weight', 'duration', 'distance'];
const same = (a: SetInputs, b: SetInputs) => fields.every(key => a[key] === b[key]);
export const hasSetChanges = (form: ActiveSetForm) => !same(form.inputs, form.baseline);
const validInputs = (value: unknown): value is SetInputs => isRecord(value)
  && fields.every(key => typeof value[key] === 'string' && value[key].length <= 20)
  && Object.keys(value).length === fields.length;

export function snapshotDraft(session: WorkoutSession | null, forms: Forms): WorkoutDraft | null {
  if (session?.status !== 'inProgress' || !session.execution) return null;
  const sets: DraftSet[] = [];
  for (const row of session.execution.exercises) for (const slot of row.sets) {
    const form = forms[slot.id];
    if (slot.status === 'skipped' || !form || !hasSetChanges(form)) continue;
    sets.push({ slotId: slot.id, resultId: slot.resultSetId ?? null, baseline: form.baseline, inputs: form.inputs });
  }
  return sets.length ? { schemaVersion: 1, sessionId: session.id, startedAt: session.startedAt, sets } : null;
}

/** Reconcile each field group with the committed workout before exposing it for editing. */
export function restoreDraft(value: unknown, session: WorkoutSession, forms: Forms) {
  if (value === null) return null;
  if (!isRecord(value) || value.schemaVersion !== 1 || !isWorkoutId(value.sessionId)
    || !isWorkoutTimestamp(value.startedAt) || !Array.isArray(value.sets)) throw Error('Invalid workout draft');
  if (value.sessionId !== session.id || value.startedAt !== session.startedAt
    || session.status !== 'inProgress' || !session.execution) return null;
  const saved = new Map<string, DraftSet>();
  for (const item of value.sets) {
    if (!isRecord(item) || !isWorkoutId(item.slotId) || saved.has(item.slotId)
      || !(item.resultId === null || isWorkoutId(item.resultId))
      || !validInputs(item.inputs) || !validInputs(item.baseline)) throw Error('Invalid set draft');
    saved.set(item.slotId, { slotId: item.slotId, resultId: item.resultId, inputs: item.inputs, baseline: item.baseline });
  }
  const restored = { ...forms };
  let first: string | null = null;
  for (const row of session.execution.exercises) {
    const entry = session.exercises.find(item => item.id === row.exerciseInstanceId);
    if (!entry) continue;
    const visible = targetFields(entry.trackingType);
    for (const slot of row.sets) {
      const draft = saved.get(slot.id), form = forms[slot.id];
      // The app may have exited after committing a result but before removing its draft.
      if (!draft || !form || slot.status === 'skipped' || draft.resultId !== (slot.resultSetId ?? null)
        || !same(form.baseline, draft.baseline) || same(form.baseline, draft.inputs)
        || fields.some(k => !visible.includes(k) && draft.inputs[k] !== form.baseline[k])) continue;
      restored[slot.id] = { ...form, inputs: draft.inputs, editing: slot.status === 'completed' };
      first ??= entry.id;
    }
  }
  return first === null ? null : { forms: restored, selectedExerciseId: first };
}
