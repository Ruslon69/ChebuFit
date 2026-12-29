import { workoutText } from '../model/workoutText';
import { createWorkoutTemplate, addTemplateExercise, removeTemplateExercise, reorderTemplateExercises, addPlannedSet, removePlannedSet, type WorkoutExerciseLookup } from '../domain/workoutOperations';
import { failure, immutable, type WorkoutResult, type WorkoutTemplate } from '../domain/workout';
import { builderDraft, draftFingerprint, setInputs, validateBuilder, workoutErrorMessage, type BuilderDraft, type BuilderErrors, type TargetField, type WorkoutFailure } from '../model/workoutBuilder';
import type { WorkoutService } from './WorkoutService';
import { parseExerciseId } from '../domain/exercise';

type Service = Pick<WorkoutService, 'loadTemplate' | 'listTemplates' | 'saveTemplate' | 'updateTemplate'>;
export type BuilderSnapshot = Readonly<{ status: 'loading' | 'ready' | 'failed' | 'missing'; draft: BuilderDraft | null; dirty: boolean; busy: boolean; saved: boolean; blocked: boolean; error: string | null; errors: BuilderErrors; failure: WorkoutFailure | null }>;
/** One controller per editor route; it owns unsaved text, never a global draft singleton. */
export function createWorkoutBuilderController(service: Service, catalog: WorkoutExerciseLookup, options: { id?: string; nextId: () => string; now: () => string }) {
  let state: BuilderSnapshot = immutable({ status: 'loading', draft: null, dirty: false, busy: false, saved: false, blocked: false, error: null, errors: {}, failure: null });
  let previous: WorkoutTemplate | null = null, initial = '', generation = 0;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<BuilderSnapshot>) => { state = immutable({ ...state, ...patch }); for (const listener of listeners) listener(); };
  const editable = () => state.status === 'ready' && !state.busy && !state.saved;
  const changed = (draft: BuilderDraft, editedKey?: string) => {
    // Keep feedback on untouched fields, including when their exercise moves.
    const errors = Object.fromEntries(Object.entries(state.errors).filter(([key]) => {
      if (key === 'form' || key === editedKey) return false;
      if (key === 'name' || key === 'description') return true;
      return Object.prototype.hasOwnProperty.call(draft.inputs, key.slice(0, key.lastIndexOf('.')));
    }));
    publish({ draft, dirty: draftFingerprint(draft) !== initial, errors });
  };
  const update = (operation: (draft: BuilderDraft, now: string) => WorkoutResult<WorkoutTemplate>) => {
    if (!editable() || !state.draft) return;
    const result = operation(state.draft, options.now());
    if (!result.ok) { publish({ error: workoutErrorMessage(result.error), failure: result }); return; }
    const draft = state.draft, inputs = Object.fromEntries(result.value.exercises.flatMap(entry => entry.plannedSets.map(set => [set.id, draft.inputs[set.id] ?? setInputs(set)])));
    changed({ ...draft, template: result.value, inputs });
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async load() {
      if (state.busy || state.dirty || state.saved || state.blocked) return;
      const request = ++generation; publish({ status: 'loading', error: null, failure: null });
      try {
        const result = options.id ? await service.loadTemplate(options.id) : await service.listTemplates();
        if (request !== generation) return;
        if (!result.ok) { publish({ status: 'failed', blocked: result.error === 'writeUncertain', error: workoutErrorMessage(result.error, 'load'), failure: result }); return; }
        if (options.id && !result.value) { publish({ status: 'missing', error: workoutText("Тренировка не найдена."), failure: failure('notFound') }); return; }
        const created = options.id ? null : createWorkoutTemplate({ id: options.nextId(), name: workoutText("Новая тренировка"), createdAt: options.now() });
        if (created && !created.ok) { publish({ status: 'failed', error: workoutText("Проверьте дату устройства и попробуйте снова."), failure: created }); return; }
        previous = options.id ? result.value as WorkoutTemplate : null;
        const draft = builderDraft(previous ?? (created as { ok: true; value: WorkoutTemplate }).value, !options.id);
        initial = draftFingerprint(draft); publish({ status: 'ready', draft, dirty: false, errors: {}, error: null, failure: null });
      } catch { if (request === generation) publish({ status: 'failed', error: workoutErrorMessage('storageUnavailable', 'load'), failure: failure('storageUnavailable') }); }
    },
    text(field: 'name' | 'description', value: string) { if (editable() && state.draft) changed({ ...state.draft, [field]: value }, field); },
    target(setId: string, field: TargetField, value: string) {
      if (editable() && state.draft?.inputs[setId]) changed({ ...state.draft, inputs: { ...state.draft.inputs, [setId]: { ...state.draft.inputs[setId], [field]: value } } }, `${setId}.${field}`);
    },
    addExercises(ids: readonly string[]) {
      update((draft, now) => {
        let value = draft.template;
        for (const exerciseId of ids) {
          const canonical = parseExerciseId(exerciseId);
          const exercise = canonical ? catalog.getById(canonical) : null; if (!exercise || exercise.id !== exerciseId) return { ok: false, error: 'unknownExercise' };
          const rowId = options.nextId();
          const added = addTemplateExercise(value, { id: rowId, exerciseId: exercise.id }, now, catalog); if (!added.ok) return added;
          const set = addPlannedSet(added.value, rowId, { id: options.nextId() }, now, catalog); if (!set.ok) return set;
          value = set.value;
        }
        return { ok: true, value };
      });
    },
    removeExercise: (id: string) => update((draft, now) => removeTemplateExercise(draft.template, id, now)),
    moveExercise(id: string, direction: -1 | 1) {
      update((draft, now) => {
        const ids = draft.template.exercises.map(entry => entry.id), index = ids.indexOf(id), target = index + direction;
        if (index < 0 || target < 0 || target >= ids.length) return { ok: false, error: 'invalidOrder' };
        [ids[index], ids[target]] = [ids[target], ids[index]];
        return reorderTemplateExercises(draft.template, ids, now);
      });
    },
    addSet: (id: string) => update((draft, now) => addPlannedSet(draft.template, id, { id: options.nextId() }, now, catalog)),
    removeSet: (row: string, id: string) => update((draft, now) => removePlannedSet(draft.template, row, id, now)),
    async save(): Promise<boolean> {
      if (!editable() || !state.draft || state.blocked) return false;
      const valid = validateBuilder(state.draft, options.now(), catalog);
      if (!valid.ok) { publish({ errors: valid.errors }); return false; }
      publish({ busy: true, error: null, errors: {}, failure: null });
      try {
        const result = previous ? await service.updateTemplate(previous, valid.value) : await service.saveTemplate(valid.value);
        if (!result.ok) { publish({ busy: false, blocked: result.error === 'writeUncertain', error: workoutErrorMessage(result.error), failure: result }); return false; }
        previous = result.value; const draft = builderDraft(result.value); initial = draftFingerprint(draft);
        publish({ draft, dirty: false, busy: false, saved: true }); return true;
      } catch { publish({ busy: false, error: workoutErrorMessage('storageUnavailable'), failure: failure('storageUnavailable') }); return false; }
    },
  };
}
export type WorkoutBuilderController = ReturnType<typeof createWorkoutBuilderController>;
