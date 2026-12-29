import { failure, hasOnlyKeys, immutable, isMetricInteger, isRecord, isWorkoutId, parseWorkoutSession, parseWorkoutTemplate, success, workoutLimits,
  type WorkoutResult, type WorkoutSession, type WorkoutTemplate } from '../domain/workout';
import { parseWorkoutCompletionFact, type WorkoutCompletionFact } from './WorkoutCompletionFact';

export type WorkoutMode = 'real' | 'developmentDemo';
export const workoutSchemaVersion = 1;
export const workoutUnits = Object.freeze({ weight: 'g', duration: 'ms', distance: 'mm' } as const);
export type WorkoutStateV1 = Readonly<{
  schemaVersion: 1; mode: WorkoutMode; revision: number; units: typeof workoutUnits;
  templates: readonly WorkoutTemplate[]; sessions: readonly WorkoutSession[];
  /** Deleted template IDs cannot later acquire a different meaning in session history. */
  deletedTemplateIds: readonly string[];
  /** Present only while a newly completed workout is awaiting delivery. */
  pendingCompletions?: readonly WorkoutCompletionFact[];
}>;
export interface WorkoutRepository {
  readonly identity: string;
  readonly mode: WorkoutMode;
  load(): Promise<WorkoutResult<WorkoutStateV1 | null>>;
  /** Compare the durable revision before committing the complete next snapshot. */
  save(state: WorkoutStateV1, expectedRevision: number): Promise<WorkoutResult<void>>;
  /** Explicit inspection only: never replace corrupt current data with an older snapshot. */
  loadRecoveryCandidate(): Promise<WorkoutResult<WorkoutStateV1 | null>>;
}
export const initialWorkoutState = (mode: WorkoutMode): WorkoutStateV1 => immutable({ schemaVersion: 1, mode, revision: 0, units: { ...workoutUnits }, templates: [], sessions: [], deletedTemplateIds: [] });
export function decodeWorkoutState(value: unknown, mode: WorkoutMode): WorkoutResult<WorkoutStateV1> {
  if (!['real', 'developmentDemo'].includes(mode)) return failure('corruptData');
  if (!isRecord(value) || !isMetricInteger(value.schemaVersion) || value.schemaVersion < 1) return failure('corruptData');
  if (value.schemaVersion !== workoutSchemaVersion) return failure('unsupportedSchema');
  if (!hasOnlyKeys(value, ['schemaVersion', 'mode', 'revision', 'units', 'templates', 'sessions', 'deletedTemplateIds', 'pendingCompletions']) || value.mode !== mode || !isMetricInteger(value.revision)
    || !isRecord(value.units) || !hasOnlyKeys(value.units, ['weight', 'duration', 'distance']) || value.units.weight !== 'g' || value.units.duration !== 'ms' || value.units.distance !== 'mm'
    || !Array.isArray(value.templates) || !Array.isArray(value.sessions) || !Array.isArray(value.deletedTemplateIds)) return failure('corruptData');
  if (value.templates.length > workoutLimits.templates || value.sessions.length > workoutLimits.sessions) return failure('limitExceeded');
  const ids = new Set<string>(), templates: WorkoutTemplate[] = [], sessions: WorkoutSession[] = [];
  for (const id of value.deletedTemplateIds) { if (!isWorkoutId(id) || ids.has(id)) return failure('corruptData'); ids.add(id); }
  for (const item of value.templates) {
    const template = parseWorkoutTemplate(item); if (!template.ok || ids.has(template.value.id)) return failure('corruptData');
    ids.add(template.value.id); templates.push(template.value);
  }
  for (const item of value.sessions) {
    const session = parseWorkoutSession(item); if (!session.ok) return session.error === 'unsupportedSchema' ? session : failure('corruptData');
    if (ids.has(session.value.id) || session.value.templateId === session.value.id) return failure('corruptData');
    ids.add(session.value.id); sessions.push(session.value);
  }
  const pendingCompletions: WorkoutCompletionFact[] = [];
  if (value.pendingCompletions !== undefined) {
    if (!Array.isArray(value.pendingCompletions) || value.pendingCompletions.length > sessions.length) return failure('corruptData', 'pendingCompletions');
    const byId = new Map(sessions.map(session => [session.id, session])), seen = new Set<string>();
    for (const item of value.pendingCompletions) {
      const parsed = parseWorkoutCompletionFact(item);
      if (!parsed.ok) return failure('corruptData', 'pendingCompletions');
      const fact = parsed.value, session = byId.get(fact.sessionId);
      if (seen.has(fact.sessionId) || session?.status !== 'completed' || session.completedAt !== fact.completedAt) return failure('corruptData', 'pendingCompletions');
      seen.add(fact.sessionId); pendingCompletions.push(fact);
    }
  }
  if (value.revision === 0 && (templates.length || sessions.length || value.deletedTemplateIds.length)) return failure('corruptData');
  return success(immutable({ schemaVersion: 1, mode, revision: value.revision, units: { ...workoutUnits }, templates, sessions, deletedTemplateIds: [...value.deletedTemplateIds] as string[],
    ...(pendingCompletions.length ? { pendingCompletions } : {}) }));
}
