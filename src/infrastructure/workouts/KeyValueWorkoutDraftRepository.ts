import type { WorkoutDraftRepository } from '../../features/workouts/application/activeWorkoutDraft';
import type { WorkoutMode } from '../../features/workouts/application/WorkoutRepository';
import type { WorkoutKeyValueStorage } from './KeyValueWorkoutRepository';

/** Separate from the two committed workout slots. One active workout per mode. */
export function createKeyValueWorkoutDraftRepository(
  storage: WorkoutKeyValueStorage & { removeItem(key: string): Promise<void> }, mode: WorkoutMode,
): WorkoutDraftRepository {
  const key = `@chebufit/workout-draft/${mode}/v1`;
  return {
    async load() {
      const raw = await storage.getItem(key);
      return raw === null ? null : JSON.parse(raw);
    },
    save: value => value === null ? storage.removeItem(key) : storage.setItem(key, JSON.stringify(value)),
  };
}
