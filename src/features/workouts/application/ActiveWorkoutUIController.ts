import type { ActiveWorkoutController, ActiveWorkoutSnapshot } from './ActiveWorkoutController';
import type { WorkoutService } from './WorkoutService';
import { failure, immutable, success, durationFromSeconds, maxRestDuration, type WorkoutResult, type WorkoutSession } from '../domain/workout';
import { nextWorkoutSet } from '../domain/workoutExecution';
import { activeSetInputs, parseActiveSetInputs, workoutProgress, type ActiveSetErrors } from '../model/activeWorkoutPresentation';
import type { SetInputs, TargetField } from '../model/workoutBuilder';
import { hasSetChanges, restoreDraft, snapshotDraft, type WorkoutDraftRepository } from './activeWorkoutDraft';
type Failure = Extract<WorkoutResult<never>, { ok: false }>;
export type ActiveSetForm = Readonly<{ inputs: SetInputs; baseline: SetInputs; editing: boolean; errors: ActiveSetErrors }>;
export type ActiveWorkoutUIState = Readonly<{ phase: 'loading' | 'ready' | 'failed'; active: ActiveWorkoutSnapshot; forms: Readonly<Record<string, ActiveSetForm>>; selectedExerciseId: string | null; actionBusy: boolean; failure: Failure | null; fallbackName: string | null; draftStatus: 'idle' | 'saving' | 'saved' | 'failed' }>;
export function createActiveWorkoutUIController(core: ActiveWorkoutController, service: Pick<WorkoutService, 'loadTemplate'>, options: { nextId: () => string; drafts?: WorkoutDraftRepository }) {
  let state: ActiveWorkoutUIState = immutable({ phase: 'loading', active: core.getSnapshot(), forms: {}, selectedExerciseId: null, actionBusy: false, failure: null, fallbackName: null, draftStatus: 'idle' });
  let recovery: Promise<WorkoutResult<WorkoutSession | null>> | null = null;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<ActiveWorkoutUIState>) => { state = immutable({ ...state, ...patch }); for (const listener of listeners) { try { listener(); } catch { /* UI observers cannot invalidate saved results. */ } } };
  const newForm = (session: WorkoutSession, slotId: string): ActiveSetForm => {
    const row = session.execution!.exercises.find(row => row.sets.some(set => set.id === slotId))!, slot = row.sets.find(set => set.id === slotId)!, entry = session.exercises.find(entry => entry.id === row.exerciseInstanceId)!;
    const inputs = activeSetInputs(entry, slot); return { inputs, baseline: inputs, editing: false, errors: {} };
  };
  const sync = () => {
    const active = core.getSnapshot(), session = active.session, sameSession = session?.id === state.active.session?.id, forms: Record<string, ActiveSetForm> = {};
    for (const row of session?.execution?.exercises ?? []) for (const slot of row.sets) forms[slot.id] = sameSession && state.forms[slot.id] ? state.forms[slot.id] : newForm(session!, slot.id);
    const next = session ? nextWorkoutSet(session) : null, oldNext = state.active.session ? nextWorkoutSet(state.active.session) : null;
    let selectedExerciseId = sameSession ? state.selectedExerciseId : null;
    if (!session?.exercises.some(entry => entry.id === selectedExerciseId) || oldNext?.exerciseInstanceId === selectedExerciseId && next?.exerciseInstanceId !== oldNext.exerciseInstanceId) selectedExerciseId = next?.exerciseInstanceId ?? session?.exercises[0]?.id ?? null;
    publish({ active, forms, selectedExerciseId });
  };
  core.subscribe(sync);
  const busy = () => state.actionBusy || state.active.busy;
  const dirty = () => Object.values(state.forms).some(hasSetChanges);
  const drafts = options.drafts;
  let draftQueue = Promise.resolve(), generation = 0, draftReadFailed = false;
  const saveDraft = () => {
    if (!drafts || draftReadFailed) return;
    const snapshot = snapshotDraft(state.active.session, state.forms);
    if (!snapshot && state.draftStatus === 'idle') return;
    const current = ++generation;
    draftQueue = draftQueue.then(async () => {
      if (current !== generation) return;
      try {
        await drafts.save(snapshot);
        if (current === generation) publish({ draftStatus: snapshot ? 'saved' : 'idle' });
      } catch {
        if (current === generation) publish({ draftStatus: 'failed' });
      }
    });
    publish({ draftStatus: 'saving' });
  };
  const loadDraft = async (session: WorkoutSession) => {
    if (!drafts) return;
    try {
      await draftQueue;
      const restored = restoreDraft(await drafts.load(), session, state.forms);
      if (restored) publish({ ...restored, draftStatus: 'saved' });
    } catch {
      // Preserve unreadable data while allowing normal workout commands to continue.
      draftReadFailed = true;
      publish({ draftStatus: 'failed' });
    }
  };
  const locked = () => busy() || state.active.blocked || !!state.active.pendingAction;
  const reset = (slotId?: string) => { const session = core.getSnapshot().session; if (!session?.execution) return;
    const forms = { ...state.forms }; for (const row of session.execution.exercises) for (const slot of row.sets) if (!slotId || slot.id === slotId) forms[slot.id] = newForm(session, slot.id);
    publish({ forms });
    saveDraft();
  };
  const perform = async <T,>(operation: () => Promise<WorkoutResult<T>>): Promise<WorkoutResult<T>> => {
    if (busy()) return failure('conflict', 'busy'); publish({ actionBusy: true, failure: null });
    try { const result = await operation(); if (!result.ok) publish({ failure: result }); return result; }
    catch { const result = failure('storageUnavailable'); publish({ failure: result }); return result; }
    finally { publish({ actionBusy: false }); }
  };
  const recover = (force = false): Promise<WorkoutResult<WorkoutSession | null>> => {
    if (recovery) return recovery;
    if (!force && state.phase === 'ready') return Promise.resolve(success(state.active.session));
    if (busy() || dirty() || state.active.pendingAction) return Promise.resolve(failure('conflict', 'unsavedValues'));
    recovery = perform(async () => {
      const result = await core.restore();
      if (result.ok) {
        if (force) reset();
        else if (result.value) await loadDraft(result.value);
        let fallbackName: string | null = null;
        if (result.value && !result.value.name && result.value.templateId) { const template = await service.loadTemplate(result.value.templateId); if (template.ok) fallbackName = template.value?.name ?? null; }
        publish({ phase: 'ready', fallbackName });
      } else publish({ phase: 'failed' });
      return result;
    }).finally(() => { recovery = null; });
    return recovery;
  };
  const requestFinish = (): WorkoutResult<Readonly<{ session: WorkoutSession; pending: number }>> => {
    if (!state.active.session || busy() || state.active.blocked || state.active.pendingAction) return failure('invalidTransition');
    if (dirty()) { const result = failure('invalidTransition', 'unsavedValues'); publish({ failure: result }); return result; }
    const progress = workoutProgress(state.active.session); if (!progress.completed) return failure('invalidTransition', 'emptyCompletion');
    return success({ session: state.active.session, pending: progress.pending });
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    hasUnsavedInputs: dirty, recover, flushDraft: () => draftQueue,
    startTemplate(templateId: string): Promise<WorkoutResult<Readonly<{ session: WorkoutSession; started: boolean }>>> {
      if (state.phase !== 'ready') return Promise.resolve(failure('conflict', 'loading'));
      if (state.active.session?.status === 'inProgress') return Promise.resolve(success({ session: state.active.session, started: false }));
      return perform(async () => {
        const result = await core.start(core.createStartRequest(templateId));
        if (result.ok) { publish({ fallbackName: null }); return success({ session: result.value, started: result.value.status === 'inProgress' }); }
        if (result.error === 'conflict' && result.path === 'activeSession') { core.discardPending(true); const existing = await core.restore(); if (existing.ok && existing.value) return success({ session: existing.value, started: false }); }
        return result;
      });
    },
    selectExercise(id: string) { if (!id || state.active.session?.exercises.some(entry => entry.id === id)) publish({ selectedExerciseId: id || null }); },
    text(slotId: string, field: TargetField, value: string) {
      const form = state.forms[slotId];
      if (!form || locked() || form.inputs[field] === value) return;
      publish({ forms: { ...state.forms, [slotId]: { ...form, inputs: { ...form.inputs, [field]: value }, errors: { ...form.errors, [field]: undefined } } } });
      saveDraft();
    },
    edit(slotId: string) { if (!locked() && state.forms[slotId]) publish({ forms: { ...state.forms, [slotId]: { ...state.forms[slotId], editing: true } } }); },
    resetForm(slotId: string) { if (!locked()) reset(slotId); },
    record(slotId: string): Promise<WorkoutResult<WorkoutSession>> {
      const session = state.active.session, form = state.forms[slotId], row = session?.execution?.exercises.find(row => row.sets.some(set => set.id === slotId)), slot = row?.sets.find(set => set.id === slotId), entry = session?.exercises.find(entry => entry.id === row?.exerciseInstanceId);
      if (locked()) return Promise.resolve(failure(state.active.blocked ? 'writeUncertain' : 'conflict', 'busy'));
      if (!session || !form || !row || !slot || !entry) return Promise.resolve(failure('notFound'));
      const parsed = parseActiveSetInputs(form.inputs, entry.trackingType);
      if (!parsed.ok) { publish({ forms: { ...state.forms, [slotId]: { ...form, errors: parsed.errors } } }); return Promise.resolve(failure('invalidSet')); }
      return perform(async () => { const result = await core.dispatch(slot.status === 'completed' ? { type: 'editResult', exerciseInstanceId: entry.id, slotId, measurements: parsed.value } : { type: 'completeSet', exerciseInstanceId: entry.id, slotId, resultId: options.nextId(), measurements: parsed.value }); if (result.ok) reset(slotId); return result; });
    },
    skip(slotId: string) {
      const row = state.active.session?.execution?.exercises.find(row => row.sets.some(set => set.id === slotId));
      if (!row) return Promise.resolve(failure('notFound'));
      if (state.forms[slotId] && hasSetChanges(state.forms[slotId])) return Promise.resolve(failure('invalidTransition', 'unsavedValues'));
      return perform(async () => { const result = await core.dispatch({ type: 'skipSet', exerciseInstanceId: row.exerciseInstanceId, slotId }); if (result.ok) reset(slotId); return result; });
    },
    addExtra(exerciseInstanceId: string) { return perform(() => core.dispatch({ type: 'addExtraSet', exerciseInstanceId, id: options.nextId() })); },
    rest(type: 'pauseRest' | 'resumeRest' | 'skipRest') { const timer = state.active.session?.execution?.timer; return timer ? perform(() => core.dispatch({ type, timerId: timer.id })) : Promise.resolve(failure('notFound')); },
    configureRest(seconds: string) { const duration = durationFromSeconds(seconds.trim().replace(',', '.')); if (!duration.ok || duration.value > maxRestDuration) return Promise.resolve(failure('invalidValue', 'restDuration')); return perform(() => core.dispatch({ type: 'configureRest', duration: duration.value })); },
    requestFinish,
    finish(previous: WorkoutSession) {
      if (previous !== state.active.session) { const result = failure('conflict'); publish({ failure: result }); return Promise.resolve(result); }
      const reviewed = requestFinish();
      if (!reviewed.ok) return Promise.resolve(reviewed);
      return perform(async () => { const result = await core.dispatch({ type: 'complete', skipPending: true }); if (result.ok) reset(); return result; });
    },
    requestCancel: core.requestCancellation, dismissCancel: core.dismissCancellation,
    cancel(token: string) { return perform(async () => { const result = await core.confirmCancellation(token); if (result.ok) reset(); return result; }); },
    retryPending() { const pending = state.active.pendingAction; return perform(async () => { const result = await core.retryPending(); if (result.ok) { if (pending?.type === 'command' && ('slotId' in pending.command)) reset(pending.command.slotId); else if (result.value.status !== 'inProgress') reset(); publish({ phase: 'ready' }); } return result; }); },
    async reloadConfirmed(): Promise<WorkoutResult<WorkoutSession | null>> { const abandoned = core.discardPending(true); if (!abandoned.ok) return abandoned; publish({ forms: {} }); return recover(true); },
  };
}
export type ActiveWorkoutUIController = ReturnType<typeof createActiveWorkoutUIController>;
