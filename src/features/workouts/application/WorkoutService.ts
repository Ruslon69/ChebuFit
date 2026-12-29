import { cancelWorkoutSession, finishWorkoutSession, startWorkoutSession, validateTemplateExercises, type WorkoutExerciseLookup } from '../domain/workoutOperations';
import { failure, immutable, isWorkoutId, isWorkoutTimestamp, parseWorkoutSession, parseWorkoutTemplate, success, type WorkoutResult, type WorkoutSession, type WorkoutTemplate } from '../domain/workout';
import { getLocalDateKey, isLocalDateKey, type LocalDateKey } from '../../../shared/utils/localCalendar';
import { initialWorkoutState, type WorkoutRepository, type WorkoutStateV1 } from './WorkoutRepository';
import { parseWorkoutCompletionFact, type WorkoutCompletionFact } from './WorkoutCompletionFact';
import { applyActiveWorkoutCommand, initializeWorkoutExecution, parseActiveWorkoutCommand, type ActiveWorkoutCommand } from '../domain/workoutExecution';
import { parseExerciseId, type ExerciseId } from '../domain/exercise';
import { parseWorkoutHistoryQuery, selectWorkoutHistory, workoutHistoryDetails, workoutHistorySummary, type WorkoutHistoryDetails, type WorkoutHistoryQuery, type WorkoutHistorySummary } from '../domain/workoutHistory';
import { calculateExerciseProgress, parseExerciseProgressQuery, type ExerciseProgress, type ExerciseProgressQuery } from '../domain/exerciseProgress';
import { createRepeatedWorkoutSession, parseWorkoutRepeatRequest, prepareWorkoutRepeat as prepareRepeatPlan, type WorkoutRepeatPlan, type WorkoutRepeatRequest } from '../domain/workoutRepeat';

type Scope = { tail: Promise<void>; listeners: Set<() => void>; completions: Set<(fact: WorkoutCompletionFact) => void> };
const scopes = new Map<string, Scope>();
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const compareId = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
export type WorkoutHistorySnapshot = Readonly<{
  revision: number;
  all: readonly WorkoutHistorySummary[];
  history: readonly WorkoutHistorySummary[];
  details: readonly WorkoutHistoryDetails[];
}>;
export function createWorkoutService(repository: WorkoutRepository, catalog: WorkoutExerciseLookup, options: { now: () => string; nextId: () => string }) {
  let scope = scopes.get(repository.identity);
  if (!scope) { scope = { tail: Promise.resolve(), listeners: new Set(), completions: new Set() }; scopes.set(repository.identity, scope); }
  const shared = scope;
  const serial = <T,>(operation: () => Promise<WorkoutResult<T>>): Promise<WorkoutResult<T>> => {
    const task = shared.tail.then(operation).catch((): WorkoutResult<T> => failure('storageUnavailable'));
    shared.tail = task.then(() => undefined); return task;
  };
  const read = async (): Promise<WorkoutResult<WorkoutStateV1>> => {
    const state = await repository.load(); return state.ok ? success(state.value ?? initialWorkoutState(repository.mode)) : state;
  };
  const commit = async <T,>(state: WorkoutStateV1, next: WorkoutStateV1, result: T, notify = true): Promise<WorkoutResult<T>> => {
    const saved = await repository.save({ ...next, revision: state.revision + 1 }, state.revision); if (!saved.ok) return saved;
    if (notify) for (const listener of shared.listeners) { try { listener(); } catch { /* Committed data survives subscriber errors. */ } }
    return success(result);
  };
  const commitTransition = async (state: WorkoutStateV1, before: WorkoutSession, next: WorkoutSession, localDay?: LocalDateKey): Promise<WorkoutResult<WorkoutSession>> => {
    const fact = before.status === 'inProgress' && next.status === 'completed' && next.completedAt && localDay
      ? immutable({ sessionId: next.id, completedAt: next.completedAt, localDay }) : null;
    const saved = await commit(state, {
      ...state, sessions: state.sessions.map(item => item.id === before.id ? next : item),
      ...(fact ? { pendingCompletions: [...(state.pendingCompletions ?? []), fact] } : {}),
    }, next);
    if (saved.ok && fact) for (const listener of shared.completions) { try { listener(fact); } catch { /* Recovery will read the durable fact. */ } }
    return saved;
  };
  const idUsed = (state: WorkoutStateV1, id: string) => state.templates.some(item => item.id === id) || state.sessions.some(item => item.id === id) || state.deletedTemplateIds.includes(id);
  const sessionReferences = (session: WorkoutSession, previous?: WorkoutSession): WorkoutResult<WorkoutSession> => {
    for (const entry of session.exercises) {
      const original = previous?.exercises.find(item => item.id === entry.id);
      if (original) {
        if (original.exerciseId !== entry.exerciseId || original.trackingType !== entry.trackingType || !same(original.plannedSets, entry.plannedSets)) return failure('conflict', 'exerciseSnapshot');
      } else {
        const exercise = catalog.getById(entry.exerciseId);
        if (!exercise || exercise.id !== entry.exerciseId) return failure('unknownExercise');
        if (exercise.trackingType !== entry.trackingType) return failure('invalidSession', 'trackingType');
      }
    }
    return success(session);
  };
  const transition = (id: string, type: 'complete' | 'cancel'): Promise<WorkoutResult<WorkoutSession>> => {
    if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
    const at = type === 'complete' ? options.now() : '';
    if (type === 'complete' && !isWorkoutTimestamp(at)) return Promise.resolve(failure('invalidTimestamp'));
    const localDay = type === 'complete' ? getLocalDateKey(new Date(at)) : undefined;
    return serial(async () => {
      const state = await read(); if (!state.ok) return state;
      const original = state.value.sessions.find(item => item.id === id); if (!original) return failure('notFound');
      if (original.execution && type === 'cancel') return failure('invalidTransition', 'confirmationRequired');
      const next = original.execution ? applyActiveWorkoutCommand(original, { type: 'complete' }, at) : type === 'complete' ? finishWorkoutSession(original, at) : cancelWorkoutSession(original);
      if (!next.ok) return next;
      if (same(original, next.value)) return success(original);
      return commitTransition(state.value, original, next.value, localDay);
    });
  };
  return {
    subscribe(listener: () => void) { shared.listeners.add(listener); return () => { shared.listeners.delete(listener); }; },
    subscribeWorkoutCompletions(listener: (fact: WorkoutCompletionFact) => void) { shared.completions.add(listener); return () => { shared.completions.delete(listener); }; },
    listPendingWorkoutCompletions(): Promise<WorkoutResult<readonly WorkoutCompletionFact[]>> {
      return serial(async () => { const state = await read(); return state.ok ? success(state.value.pendingCompletions ?? immutable([])) : state; });
    },
    acknowledgeWorkoutCompletion(fact: WorkoutCompletionFact): Promise<WorkoutResult<void>> {
      const parsed = parseWorkoutCompletionFact(fact); if (!parsed.ok) return Promise.resolve(parsed);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const pending = state.value.pendingCompletions?.find(item => item.sessionId === parsed.value.sessionId);
        if (!pending) return success(undefined);
        if (!same(pending, parsed.value)) return failure('conflict', 'pendingCompletions');
        const { pendingCompletions, ...next } = state.value;
        const remaining = pendingCompletions!.filter(item => item.sessionId !== pending.sessionId);
        // Delivery metadata changes neither history nor active UI; do not reload their subscribers.
        return commit(state.value, { ...next, ...(remaining.length ? { pendingCompletions: remaining } : {}) }, undefined, false);
      });
    },
    saveTemplate(template: WorkoutTemplate): Promise<WorkoutResult<WorkoutTemplate>> {
      const parsed = validateTemplateExercises(template, catalog); if (!parsed.ok) return Promise.resolve(parsed);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        if (idUsed(state.value, parsed.value.id)) return failure('duplicateId');
        return commit(state.value, { ...state.value, templates: [...state.value.templates, parsed.value] }, parsed.value);
      });
    },
    /** Previous and next are detached at invocation; stale editor snapshots cannot overwrite newer work. */
    updateTemplate(previous: WorkoutTemplate, next: WorkoutTemplate): Promise<WorkoutResult<WorkoutTemplate>> {
      const before = parseWorkoutTemplate(previous), after = validateTemplateExercises(next, catalog);
      if (!before.ok) return Promise.resolve(before); if (!after.ok) return Promise.resolve(after);
      if (before.value.id !== after.value.id || before.value.createdAt !== after.value.createdAt || after.value.updatedAt < before.value.updatedAt) return Promise.resolve(failure('conflict'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const current = state.value.templates.find(item => item.id === before.value.id); if (!current) return failure('notFound');
        if (!same(current, before.value)) return failure('conflict');
        return commit(state.value, { ...state.value, templates: state.value.templates.map(item => item.id === after.value.id ? after.value : item) }, after.value);
      });
    },
    deleteTemplate(id: string, expected?: WorkoutTemplate): Promise<WorkoutResult<void>> {
      if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
      const before = expected === undefined ? undefined : parseWorkoutTemplate(expected);
      if (before && !before.ok) return Promise.resolve(before);
      if (before?.ok && before.value.id !== id) return Promise.resolve(failure('conflict'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const current = state.value.templates.find(item => item.id === id); if (!current) return failure('notFound');
        if (before?.ok && !same(current, before.value)) return failure('conflict');
        return commit(state.value, { ...state.value, templates: state.value.templates.filter(item => item.id !== id), deletedTemplateIds: [...state.value.deletedTemplateIds, id] }, undefined);
      });
    },
    listTemplates(): Promise<WorkoutResult<readonly WorkoutTemplate[]>> {
      return serial(async () => { const state = await read(); return state.ok ? success(immutable([...state.value.templates].sort((a, b) => compareId(b.updatedAt, a.updatedAt) || compareId(a.id, b.id)))) : state; });
    },
    loadTemplate(id: string): Promise<WorkoutResult<WorkoutTemplate | null>> {
      if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
      return serial(async () => { const state = await read(); return state.ok ? success(state.value.templates.find(item => item.id === id) ?? null) : state; });
    },
    saveSession(session: WorkoutSession): Promise<WorkoutResult<WorkoutSession>> {
      const parsed = parseWorkoutSession(session); if (!parsed.ok) return Promise.resolve(parsed);
      const referenced = sessionReferences(parsed.value); if (!referenced.ok) return Promise.resolve(referenced);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        if (idUsed(state.value, parsed.value.id)) return failure('duplicateId');
        if (parsed.value.status === 'inProgress' && state.value.sessions.some(item => item.status === 'inProgress')) return failure('conflict', 'activeSession');
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, parsed.value] }, parsed.value);
      });
    },
    updateSession(previous: WorkoutSession, next: WorkoutSession): Promise<WorkoutResult<WorkoutSession>> {
      const before = parseWorkoutSession(previous), after = parseWorkoutSession(next);
      if (!before.ok) return Promise.resolve(before); if (!after.ok) return Promise.resolve(after);
      if (before.value.status !== 'inProgress') return Promise.resolve(failure('invalidTransition'));
      if (before.value.id !== after.value.id || before.value.name !== after.value.name || before.value.startedAt !== after.value.startedAt || before.value.templateId !== after.value.templateId || !same(before.value.repeat, after.value.repeat)) return Promise.resolve(failure('conflict'));
      const referenced = sessionReferences(after.value, before.value); if (!referenced.ok) return Promise.resolve(referenced);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const current = state.value.sessions.find(item => item.id === before.value.id); if (!current) return failure('notFound');
        if (!same(current, before.value)) return failure('conflict');
        if (current.execution && !same(current, after.value)) return failure('invalidTransition', 'managedExecution');
        return commit(state.value, { ...state.value, sessions: state.value.sessions.map(item => item.id === after.value.id ? after.value : item) }, after.value);
      });
    },
    startSession(templateId?: string): Promise<WorkoutResult<WorkoutSession>> {
      if (templateId !== undefined && !isWorkoutId(templateId)) return Promise.resolve(failure('invalidId'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const template = templateId === undefined ? undefined : state.value.templates.find(item => item.id === templateId);
        if (templateId !== undefined && !template) return failure('notFound');
        if (state.value.sessions.some(item => item.status === 'inProgress')) return failure('conflict', 'activeSession');
        const session = startWorkoutSession({ id: options.nextId(), startedAt: options.now(), template, exerciseIds: template?.exercises.map(() => options.nextId()) ?? [] }, catalog);
        if (!session.ok) return session;
        if (idUsed(state.value, session.value.id)) return failure('duplicateId');
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, session.value] }, session.value);
      });
    },
    completeSession: (id: string) => transition(id, 'complete'),
    cancelSession: (id: string) => transition(id, 'cancel'),
    /** A stable request ID is also the session ID, including retries after restart. */
    startActiveWorkout(templateId: string, requestId: string): Promise<WorkoutResult<WorkoutSession>> {
      if (!isWorkoutId(templateId) || !isWorkoutId(requestId)) return Promise.resolve(failure('invalidId'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const replay = state.value.sessions.find(item => item.id === requestId);
        if (replay) {
          if (replay.repeat) return failure('conflict', 'startRequest');
          if (replay.templateId !== templateId) return failure('conflict', 'startRequest');
          if (replay.status !== 'inProgress' || replay.execution) return success(replay);
          if (state.value.sessions.filter(item => item.status === 'inProgress').length !== 1) return failure('conflict', 'multipleActiveSessions');
          const adopted = initializeWorkoutExecution(replay); if (!adopted.ok) return adopted;
          return commit(state.value, { ...state.value, sessions: state.value.sessions.map(item => item.id === replay.id ? adopted.value : item) }, adopted.value);
        }
        if (idUsed(state.value, requestId)) return failure('duplicateId');
        if (state.value.sessions.some(item => item.status === 'inProgress')) return failure('conflict', 'activeSession');
        const template = state.value.templates.find(item => item.id === templateId); if (!template) return failure('notFound');
        if (!template.exercises.length) return failure('invalidTemplate', 'emptyWorkout');
        const started = startWorkoutSession({ id: requestId, startedAt: options.now(), template, exerciseIds: template.exercises.map(() => options.nextId()) }, catalog); if (!started.ok) return started;
        const session = initializeWorkoutExecution({ ...started.value, name: template.name }); if (!session.ok) return session;
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, session.value] }, session.value);
      });
    },
    resumeActiveWorkout(): Promise<WorkoutResult<WorkoutSession | null>> {
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const active = state.value.sessions.filter(item => item.status === 'inProgress');
        if (active.length > 1) return failure('conflict', 'multipleActiveSessions');
        if (!active.length) return success(null);
        if (active[0].execution) return success(active[0]);
        const session = initializeWorkoutExecution(active[0]); if (!session.ok) return session;
        return commit(state.value, { ...state.value, sessions: state.value.sessions.map(item => item.id === session.value.id ? session.value : item) }, session.value);
      });
    },
    executeActiveWorkout(previous: WorkoutSession, input: ActiveWorkoutCommand, at: string, completionLocalDay?: LocalDateKey): Promise<WorkoutResult<WorkoutSession>> {
      const before = parseWorkoutSession(previous), command = parseActiveWorkoutCommand(input);
      if (!before.ok) return Promise.resolve(before); if (!command.ok) return Promise.resolve(command);
      if (!isWorkoutTimestamp(at)) return Promise.resolve(failure('invalidTimestamp'));
      const localDay = command.value.type === 'complete' ? completionLocalDay ?? getLocalDateKey(new Date(at)) : undefined;
      if (localDay !== undefined && !isLocalDateKey(localDay)) return Promise.resolve(failure('invalidValue', 'completionLocalDay'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const current = state.value.sessions.find(item => item.id === before.value.id); if (!current) return failure('notFound');
        if (current.status === 'inProgress' && state.value.sessions.filter(item => item.status === 'inProgress').length !== 1) return failure('conflict', 'multipleActiveSessions');
        const next = applyActiveWorkoutCommand(current, command.value, at);
        // Replays that already match durable state are safe without another commit/timer.
        if (next.ok && same(next.value, current)) return success(current);
        if (!same(current, before.value)) return failure('conflict', 'sessionSnapshot');
        if (!next.ok) return next;
        return commitTransition(state.value, current, next.value, localDay);
      });
    },
    loadSession(id: string): Promise<WorkoutResult<WorkoutSession | null>> {
      if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
      return serial(async () => { const state = await read(); return state.ok ? success(state.value.sessions.find(item => item.id === id) ?? null) : state; });
    },
    listSessionHistory(): Promise<WorkoutResult<readonly WorkoutSession[]>> {
      return serial(async () => { const state = await read(); return state.ok ? success(immutable(state.value.sessions.filter(item => item.status !== 'inProgress').sort((a, b) => compareId(b.startedAt, a.startedAt) || compareId(a.id, b.id)))) : state; });
    },
    listActiveSessions(): Promise<WorkoutResult<readonly WorkoutSession[]>> {
      return serial(async () => { const state = await read(); return state.ok ? success(immutable(state.value.sessions.filter(item => item.status === 'inProgress').sort((a, b) => compareId(b.startedAt, a.startedAt) || compareId(a.id, b.id)))) : state; });
    },
    /** Completed-only by default; legacy listSessionHistory() keeps its existing terminal-session contract. */
    listWorkoutHistory(query: WorkoutHistoryQuery = {}): Promise<WorkoutResult<readonly WorkoutHistorySummary[]>> {
      const parsed = parseWorkoutHistoryQuery(query); if (!parsed.ok) return Promise.resolve(parsed);
      return serial(async (): Promise<WorkoutResult<readonly WorkoutHistorySummary[]>> => {
        const state = await read(); if (!state.ok) return state;
        const selected = selectWorkoutHistory(state.value.sessions, parsed.value); if (!selected.ok) return selected;
        const history: WorkoutHistorySummary[] = [];
        for (const session of selected.value) { const summary = workoutHistorySummary(session, state.value.templates); if (!summary.ok) return summary; history.push(summary.value); }
        return success(immutable(history));
      });
    },
    /** One durable read for the dashboard and filtered list, all from the same revision. */
    getWorkoutHistorySnapshot(query: WorkoutHistoryQuery = {}): Promise<WorkoutResult<WorkoutHistorySnapshot>> {
      const parsed = parseWorkoutHistoryQuery(query); if (!parsed.ok) return Promise.resolve(parsed);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const allSessions = selectWorkoutHistory(state.value.sessions); if (!allSessions.ok) return allSessions;
        const q = parsed.value;
        const selected = q.order === 'newestFirst' && q.status === 'completed' && !q.from && !q.to && !q.exerciseId && !q.templateId
          ? allSessions : selectWorkoutHistory(state.value.sessions, q);
        if (!selected.ok) return selected;
        const all: WorkoutHistorySummary[] = [], details: WorkoutHistoryDetails[] = [], byId = new Map<string, WorkoutHistorySummary>();
        for (const session of allSessions.value) {
          const detail = workoutHistoryDetails(session, catalog, state.value.templates); if (!detail.ok) return detail;
          const { exercises, ...summary } = detail.value;
          details.push(detail.value); all.push(summary); byId.set(session.id, summary);
        }
        const history: WorkoutHistorySummary[] = [];
        for (const session of selected.value) {
          const cached = byId.get(session.id);
          if (cached) history.push(cached);
          else {
            const summary = workoutHistorySummary(session, state.value.templates); if (!summary.ok) return summary;
            history.push(summary.value);
          }
        }
        return success(immutable({ revision: state.value.revision, all, history, details }));
      });
    },
    getWorkoutHistoryDetails(id: string): Promise<WorkoutResult<WorkoutHistoryDetails>> {
      if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
      return serial(async () => { const state = await read(); if (!state.ok) return state; const session = state.value.sessions.find(s => s.id === id);
        return session ? workoutHistoryDetails(session, catalog, state.value.templates) : failure('notFound', 'historySession'); });
    },
    getExerciseProgress(exerciseId: ExerciseId, query: ExerciseProgressQuery = {}): Promise<WorkoutResult<ExerciseProgress>> {
      if (!parseExerciseId(exerciseId)) return Promise.resolve(failure('invalidId', 'exerciseId'));
      const parsed = parseExerciseProgressQuery(query); if (!parsed.ok) return Promise.resolve(parsed);
      return serial(async () => { const state = await read(); return state.ok ? calculateExerciseProgress(state.value.sessions, exerciseId, parsed.value) : state; });
    },
    /** Read-only preview: does not allocate IDs, create templates or start a session. */
    prepareWorkoutRepeat(sourceSessionId: string, useCompletedSetsAsTargets = false): Promise<WorkoutResult<WorkoutRepeatPlan>> {
      if (!isWorkoutId(sourceSessionId)) return Promise.resolve(failure('invalidId'));
      if (typeof useCompletedSetsAsTargets !== 'boolean') return Promise.resolve(failure('invalidValue', 'useCompletedSetsAsTargets'));
      return serial(async () => { const state = await read(); if (!state.ok) return state; const source = state.value.sessions.find(s => s.id === sourceSessionId);
        return source ? prepareRepeatPlan(source, useCompletedSetsAsTargets) : failure('notFound', 'sourceSession'); });
    },
    startWorkoutRepeat(input: WorkoutRepeatRequest): Promise<WorkoutResult<WorkoutSession>> {
      const parsed = parseWorkoutRepeatRequest(input); if (!parsed.ok) return Promise.resolve(parsed);
      const request = parsed.value;
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const replay = state.value.sessions.find(s => s.id === request.requestId);
        if (replay) {
          if (replay.repeat?.sourceSessionId !== request.sourceSessionId || replay.repeat.useCompletedSetsAsTargets !== request.useCompletedSetsAsTargets) return failure('conflict', 'repeatRequest');
          if (replay.status === 'inProgress' && state.value.sessions.filter(s => s.status === 'inProgress').length !== 1) return failure('conflict', 'multipleActiveSessions');
          return success(replay);
        }
        if (state.value.sessions.some(s => s.status === 'inProgress')) return failure('conflict', 'activeSession');
        const source = state.value.sessions.find(s => s.id === request.sourceSessionId); if (!source) return failure('notFound', 'sourceSession');
        const plan = prepareRepeatPlan(source, request.useCompletedSetsAsTargets); if (!plan.ok) return plan;
        const reserved = new Set(state.value.deletedTemplateIds);
        for (const template of state.value.templates) { reserved.add(template.id); for (const row of template.exercises) { reserved.add(row.id); for (const set of row.plannedSets) reserved.add(set.id); } }
        for (const session of state.value.sessions) { reserved.add(session.id); for (const row of session.exercises) { reserved.add(row.id); for (const set of [...row.plannedSets, ...row.sets]) reserved.add(set.id); } for (const row of session.execution?.exercises ?? []) for (const slot of row.sets) reserved.add(slot.id); }
        const exerciseIds = plan.value.exercises.map(() => options.nextId()), plannedSetIds = plan.value.exercises.map(row => row.sets.map(() => options.nextId()));
        if ([request.requestId, ...exerciseIds, ...plannedSetIds.flat()].some(id => reserved.has(id))) return failure('duplicateId', 'repeatIdentities');
        const session = createRepeatedWorkoutSession(source, { id: request.requestId, startedAt: options.now(), exerciseIds, plannedSetIds, useCompletedSetsAsTargets: request.useCompletedSetsAsTargets }, catalog); if (!session.ok) return session;
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, session.value] }, session.value);
      });
    },
    loadRecoveryCandidate: () => serial(() => repository.loadRecoveryCandidate()),
  };
}
export type WorkoutService = ReturnType<typeof createWorkoutService>;
