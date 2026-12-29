import { isLocalDateKey, type LocalDateKey } from '../../../shared/utils/localCalendar';
import { failure, hasOnlyKeys, immutable, isRecord, isWorkoutId, isWorkoutTimestamp, success, type WorkoutResult } from '../domain/workout';

/** The original local calendar day travels with the durable completion. */
export type WorkoutCompletionFact = Readonly<{ sessionId: string; completedAt: string; localDay: LocalDateKey }>;

export function parseWorkoutCompletionFact(value: unknown): WorkoutResult<WorkoutCompletionFact> {
  if (!isRecord(value) || !hasOnlyKeys(value, ['sessionId', 'completedAt', 'localDay'])
    || !isWorkoutId(value.sessionId) || !isWorkoutTimestamp(value.completedAt) || !isLocalDateKey(value.localDay)) {
    return failure('invalidValue', 'pendingCompletions');
  }
  return success(immutable({ sessionId: value.sessionId, completedAt: value.completedAt, localDay: value.localDay }));
}
