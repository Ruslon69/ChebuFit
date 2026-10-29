import { cancelWorkoutSession, finishWorkoutSession, startWorkoutSession, validateTemplateExercises, type WorkoutExerciseLookup } from '../domain/workoutOperations';
import { failure, immutable, isWorkoutId, parseWorkoutSession, parseWorkoutTemplate, success, type WorkoutResult, type WorkoutSession, type WorkoutTemplate } from '../domain/workout';
import { initialWorkoutState, type WorkoutRepository, type WorkoutStateV1 } from './WorkoutRepository';

type Scope = { tail: Promise<void>; listeners: Set<() => void> };
const scopes = new Map<string, Scope>();
const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const compareId = (left: string, right: string) => left < right ? -1 : left > right ? 1 : 0;
export function createWorkoutService(repository: WorkoutRepository, catalog: WorkoutExerciseLookup, options: { now: () => string; nextId: () => string }) {
  let scope = scopes.get(repository.identity);
  if (!scope) { scope = { tail: Promise.resolve(), listeners: new Set() }; scopes.set(repository.identity, scope); }
  const shared = scope;
  const serial = <T,>(operation: () => Promise<WorkoutResult<T>>): Promise<WorkoutResult<T>> => {
    const task = shared.tail.then(operation).catch((): WorkoutResult<T> => failure('storageUnavailable'));
    shared.tail = task.then(() => undefined); return task;
  };
  const read = async (): Promise<WorkoutResult<WorkoutStateV1>> => {
    const state = await repository.load(); return state.ok ? success(state.value ?? initialWorkoutState(repository.mode)) : state;
  };
  const commit = async <T,>(state: WorkoutStateV1, next: WorkoutStateV1, result: T): Promise<WorkoutResult<T>> => {
    const saved = await repository.save({ ...next, revision: state.revision + 1 }, state.revision); if (!saved.ok) return saved;
    for (const listener of shared.listeners) { try { listener(); } catch { /* Committed data survives subscriber errors. */ } }
    return success(result);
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
  const transition = (id: string, action: (session: WorkoutSession) => WorkoutResult<WorkoutSession>): Promise<WorkoutResult<WorkoutSession>> => {
    if (!isWorkoutId(id)) return Promise.resolve(failure('invalidId'));
    return serial(async () => {
      const state = await read(); if (!state.ok) return state;
      const original = state.value.sessions.find(item => item.id === id); if (!original) return failure('notFound');
      const next = action(original); if (!next.ok) return next;
      return commit(state.value, { ...state.value, sessions: state.value.sessions.map(item => item.id === id ? next.value : item) }, next.value);
    });
  };
  return {
    subscribe(listener: () => void) { shared.listeners.add(listener); return () => { shared.listeners.delete(listener); }; },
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
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, parsed.value] }, parsed.value);
      });
    },
    updateSession(previous: WorkoutSession, next: WorkoutSession): Promise<WorkoutResult<WorkoutSession>> {
      const before = parseWorkoutSession(previous), after = parseWorkoutSession(next);
      if (!before.ok) return Promise.resolve(before); if (!after.ok) return Promise.resolve(after);
      if (before.value.status !== 'inProgress') return Promise.resolve(failure('invalidTransition'));
      if (before.value.id !== after.value.id || before.value.startedAt !== after.value.startedAt || before.value.templateId !== after.value.templateId) return Promise.resolve(failure('conflict'));
      const referenced = sessionReferences(after.value, before.value); if (!referenced.ok) return Promise.resolve(referenced);
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const current = state.value.sessions.find(item => item.id === before.value.id); if (!current) return failure('notFound');
        if (!same(current, before.value)) return failure('conflict');
        return commit(state.value, { ...state.value, sessions: state.value.sessions.map(item => item.id === after.value.id ? after.value : item) }, after.value);
      });
    },
    startSession(templateId?: string): Promise<WorkoutResult<WorkoutSession>> {
      if (templateId !== undefined && !isWorkoutId(templateId)) return Promise.resolve(failure('invalidId'));
      return serial(async () => {
        const state = await read(); if (!state.ok) return state;
        const template = templateId === undefined ? undefined : state.value.templates.find(item => item.id === templateId);
        if (templateId !== undefined && !template) return failure('notFound');
        const session = startWorkoutSession({ id: options.nextId(), startedAt: options.now(), template, exerciseIds: template?.exercises.map(() => options.nextId()) ?? [] }, catalog);
        if (!session.ok) return session;
        if (idUsed(state.value, session.value.id)) return failure('duplicateId');
        return commit(state.value, { ...state.value, sessions: [...state.value.sessions, session.value] }, session.value);
      });
    },
    completeSession: (id: string) => transition(id, session => finishWorkoutSession(session, options.now())),
    cancelSession: (id: string) => transition(id, cancelWorkoutSession),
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
    loadRecoveryCandidate: () => serial(() => repository.loadRecoveryCandidate()),
  };
}
export type WorkoutService = ReturnType<typeof createWorkoutService>;
