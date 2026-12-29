import type { WorkoutSession, WorkoutTemplate } from '../../workouts';
import type { TodayViewModel } from './TodayViewModel';

export function todayClock(now: Date): Pick<TodayViewModel, 'date' | 'greeting'> {
  const hour = now.getHours();
  return { date: now.toISOString(), greeting: hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening' };
}

/** Saved plans are suggestions, never a fabricated schedule or estimated duration. */
export function todayWorkout(active: WorkoutSession | null, templates: readonly WorkoutTemplate[]): TodayViewModel['workout'] {
  if (active?.status === 'inProgress') return { title: active.name ?? '', exerciseCount: active.exercises.length, active: true };
  const template = templates.find(item => item.exercises.length > 0);
  return template ? { title: template.name, exerciseCount: template.exercises.length, active: false } : null;
}
