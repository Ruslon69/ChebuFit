import type { WorkoutService } from './WorkoutService';
import type { WorkoutHistoryDetails, WorkoutHistorySummary } from '../domain/workoutHistory';
import { progressFromHistoryDetails, type ExerciseProgress } from '../domain/exerciseProgress';
import type { ExerciseId } from '../domain/exercise';
import { failure, immutable, success, type WorkoutResult, type WorkoutSession } from '../domain/workout';
import type { WorkoutRepeatRequest } from '../domain/workoutRepeat';
import { emptyHistoryFilters, localHistoryQuery, type HistoryFilters } from '../model/historyPresentation';
type Failure = Extract<WorkoutResult<never>, { ok: false }>;
type HistoryPort = Pick<WorkoutService, 'getWorkoutHistorySnapshot' | 'getExerciseProgress'>;
export type WorkoutHistoryState = Readonly<{
  phase: 'loading' | 'ready' | 'failed'; failure: Failure | null; filters: HistoryFilters;
  all: readonly WorkoutHistorySummary[]; history: readonly WorkoutHistorySummary[]; details: readonly WorkoutHistoryDetails[];
  selectedExerciseId: ExerciseId | null; progress: ExerciseProgress | null; progressBusy: boolean; progressFailure: Failure | null;
}>;
export function createWorkoutHistoryController(service: HistoryPort, includeProgress = true) {
  let state: WorkoutHistoryState = immutable({ phase: 'loading', failure: null, filters: emptyHistoryFilters, all: [], history: [], details: [], selectedExerciseId: null, progress: null, progressBusy: false, progressFailure: null });
  let generation = 0, selection = 0;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<WorkoutHistoryState>) => { state = immutable({ ...state, ...patch }); for (const l of listeners) l(); };
  const selectExercise = async (id: ExerciseId): Promise<void> => {
    if (state.phase === 'ready') {
      ++selection;
      const result = progressFromHistoryDetails(state.details, id);
      publish({ selectedExerciseId: id, progress: result.ok ? result.value : null, progressBusy: false, progressFailure: result.ok ? null : result });
      return;
    }
    const token = ++selection; publish({ selectedExerciseId: id, progress: null, progressBusy: true, progressFailure: null });
    try { const result = await service.getExerciseProgress(id); if (token !== selection) return; publish(result.ok ? { progress: result.value, progressBusy: false } : { progressFailure: result, progressBusy: false }); }
    catch { if (token === selection) publish({ progressBusy: false, progressFailure: failure('storageUnavailable') }); }
  };
  const load = async (input: HistoryFilters = state.filters): Promise<WorkoutResult<void>> => {
    const filters = immutable({ ...input }), query = localHistoryQuery(filters);
    if (!query.ok) return query;
    const token = ++generation; ++selection;
    publish({ phase: 'loading', failure: null, filters, progress: null, progressBusy: false, progressFailure: null });
    try {
      const snapshot = await service.getWorkoutHistorySnapshot(query.value); if (token !== generation) return success(undefined);
      if (!snapshot.ok) { publish({ phase: 'failed', failure: snapshot, all: [], history: [], details: [] }); return snapshot; }
      const { all, history, details } = snapshot.value;
      if (!includeProgress) {
        publish({ phase: 'ready', all, history, details, selectedExerciseId: null });
        return success(undefined);
      }
      const ids = details.flatMap(s => s.exercises.filter(e => e.completedSets.length).map(e => e.exerciseId));
      const selectedExerciseId = state.selectedExerciseId && ids.includes(state.selectedExerciseId) ? state.selectedExerciseId : ids[0] ?? null;
      const result = selectedExerciseId ? progressFromHistoryDetails(details, selectedExerciseId) : null;
      ++selection;
      publish({ phase: 'ready', all, history, details, selectedExerciseId, progress: result?.ok ? result.value : null,
        progressBusy: false, progressFailure: result && !result.ok ? result : null });
      return success(undefined);
    } catch { const result = failure('storageUnavailable'); if (token === generation) publish({ phase: 'failed', failure: result, all: [], history: [], details: [] }); return result; }
  };
  return { getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }, load, selectExercise,
    dispose() { ++generation; ++selection; listeners.clear(); } };
}

export type WorkoutRepeatState = Readonly<{ busy: boolean; blocked: boolean; failure: Failure | null; session: WorkoutSession | null }>;
/** One request identity per explicit confirmation; retries never allocate a new start identity. */
export function createWorkoutHistoryRepeatController(service: Pick<WorkoutService, 'startWorkoutRepeat'>, sourceSessionId: string, options: { nextId: () => string; canStart: () => WorkoutResult<void> }) {
  let state: WorkoutRepeatState = immutable({ busy: false, blocked: false, failure: null, session: null }), request: WorkoutRepeatRequest | null = null;
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<WorkoutRepeatState>) => { state = immutable({ ...state, ...patch }); for (const l of listeners) l(); };
  return { getSnapshot: () => state, subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async start(useCompletedSetsAsTargets: boolean, confirmed: boolean): Promise<WorkoutResult<WorkoutSession>> {
      if (confirmed !== true) return failure('invalidTransition', 'confirmationRequired');
      if (state.blocked) return failure('writeUncertain');
      if (state.busy) return failure('conflict', 'busy');
      if (state.session) return success(state.session);
      const allowed = options.canStart(); if (!allowed.ok) { publish({ failure: allowed }); return allowed; }
      if (request && request.useCompletedSetsAsTargets !== useCompletedSetsAsTargets) { const result = failure('conflict', 'repeatIntent'); publish({ failure: result }); return result; }
      request ??= immutable({ sourceSessionId, requestId: options.nextId(), confirmed: true, useCompletedSetsAsTargets });
      publish({ busy: true, failure: null });
      try { const result = await service.startWorkoutRepeat(request); publish(result.ok ? { busy: false, session: result.value } : { busy: false, failure: result, blocked: result.error === 'writeUncertain' }); return result; }
      catch { const result = failure('writeUncertain'); publish({ busy: false, blocked: true, failure: result }); return result; }
    },
  };
}
