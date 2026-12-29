import { failure, immutable, isRecord, isWorkoutId, success, type WorkoutResult, type WorkoutSession } from '../domain/workout';
import { applyActiveWorkoutCommand, parseActiveWorkoutCommand, type ActiveWorkoutCommand } from '../domain/workoutExecution';
import { restTimerView } from '../domain/restTimer';
import type { WorkoutService } from './WorkoutService';
import { getLocalDateKey, type LocalDateKey } from '../../../shared/utils/localCalendar';
type PendingAction = Readonly<{ type: 'start'; templateId: string; requestId: string }> | Readonly<{ type: 'command'; previous: WorkoutSession; command: ActiveWorkoutCommand; at: string; completionLocalDay?: LocalDateKey }>;
type Failure = Extract<WorkoutResult<never>, { ok: false }>;
export type CancellationRequest = Readonly<{ id: string; previous: WorkoutSession }>;
export type ActiveWorkoutSnapshot = Readonly<{ session: WorkoutSession | null; busy: boolean; blocked: boolean; failure: Failure | null; pendingAction: PendingAction | null; cancellation: CancellationRequest | null }>;
/** No interval or AppState listener: UI reads timer() when rendering/foregrounding. */
export function createActiveWorkoutController(service: Pick<WorkoutService, 'startActiveWorkout' | 'resumeActiveWorkout' | 'executeActiveWorkout'>, options: { now: () => string; nextId: () => string }) {
  let state: ActiveWorkoutSnapshot = immutable({ session: null, busy: false, blocked: false, failure: null, pendingAction: null, cancellation: null });
  const listeners = new Set<() => void>();
  const publish = (patch: Partial<ActiveWorkoutSnapshot>) => { state = immutable({ ...state, ...patch }); for (const listener of listeners) { try { listener(); } catch { /* Observer failures cannot roll back a persisted set. */ } } };
  const unavailable = () => state.blocked ? failure('writeUncertain') : state.busy ? failure('conflict', 'busy') : null;
  const perform = async (pending: PendingAction): Promise<WorkoutResult<WorkoutSession>> => {
    const blocked = unavailable(); if (blocked) return blocked;
    publish({ busy: true, pendingAction: pending, failure: null });
    let result: WorkoutResult<WorkoutSession>;
    try { result = pending.type === 'start' ? await service.startActiveWorkout(pending.templateId, pending.requestId) : await service.executeActiveWorkout(pending.previous, pending.command, pending.at, pending.completionLocalDay); }
    catch { result = failure('storageUnavailable'); }
    if (result.ok) publish({ session: result.value, busy: false, pendingAction: null, cancellation: null });
    else publish({ busy: false, failure: result, blocked: result.error === 'writeUncertain' });
    return result;
  };
  const dispatch = (input: ActiveWorkoutCommand): Promise<WorkoutResult<WorkoutSession>> => {
    const blocked = unavailable(); if (blocked) return Promise.resolve(blocked);
    if (state.pendingAction) return Promise.resolve(failure('conflict', 'pendingAction'));
    if (!state.session) return Promise.resolve(failure('notFound', 'activeSession'));
    const command = parseActiveWorkoutCommand(input); if (!command.ok) { publish({ failure: command }); return Promise.resolve(command); }
    const at = options.now(), preview = applyActiveWorkoutCommand(state.session, command.value, at);
    if (!preview.ok) { publish({ failure: preview }); return Promise.resolve(preview); }
    const completionLocalDay = command.value.type === 'complete' ? getLocalDateKey(new Date(at)) : undefined;
    return perform(immutable({ type: 'command', previous: state.session, command: command.value, at, ...(completionLocalDay ? { completionLocalDay } : {}) }));
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    createStartRequest(templateId: string) { return immutable({ templateId, requestId: options.nextId() }); },
    start(request: Readonly<{ templateId: string; requestId: string }>) {
      if (!isRecord(request) || !isWorkoutId(request.templateId) || !isWorkoutId(request.requestId)) return Promise.resolve(failure('invalidId'));
      if (state.pendingAction) return Promise.resolve(failure('conflict', 'pendingAction'));
      return perform(immutable({ type: 'start', templateId: request.templateId, requestId: request.requestId }));
    },
    async restore(): Promise<WorkoutResult<WorkoutSession | null>> {
      const blocked = unavailable(); if (blocked) return blocked;
      if (state.pendingAction) return failure('conflict', 'pendingAction');
      publish({ busy: true, failure: null });
      let result: WorkoutResult<WorkoutSession | null>; try { result = await service.resumeActiveWorkout(); } catch { result = failure('storageUnavailable'); }
      if (result.ok) publish({ session: result.value, busy: false, cancellation: null });
      else publish({ busy: false, failure: result, blocked: result.error === 'writeUncertain' });
      return result;
    },
    dispatch,
    retryPending() { return state.pendingAction ? perform(state.pendingAction) : Promise.resolve(failure('notFound', 'pendingAction')); },
    discardPending(confirmed: boolean): WorkoutResult<void> {
      const blocked = unavailable(); if (blocked) return blocked;
      if (confirmed !== true) return failure('invalidTransition', 'confirmationRequired');
      publish({ pendingAction: null, failure: null, cancellation: null }); return success(undefined);
    },
    requestCancellation(): WorkoutResult<CancellationRequest> {
      const blocked = unavailable(); if (blocked) return blocked;
      if (state.pendingAction) return failure('conflict', 'pendingAction');
      if (!state.session || state.session.status !== 'inProgress') return failure('invalidTransition');
      if (state.cancellation) return success(state.cancellation);
      const request = immutable({ id: options.nextId(), previous: state.session }); publish({ cancellation: request }); return success(request);
    },
    dismissCancellation() { if (!state.busy) publish({ cancellation: null }); },
    confirmCancellation(id: string) {
      if (!state.cancellation || state.cancellation.id !== id || state.cancellation.previous !== state.session) return Promise.resolve(failure('conflict', 'confirmation'));
      return dispatch({ type: 'cancel', confirmed: true });
    },
    timer(now = options.now()) { const timer = state.session?.execution?.timer; return timer ? restTimerView(timer, now) : success(null); },
  };
}
export type ActiveWorkoutController = ReturnType<typeof createActiveWorkoutController>;
