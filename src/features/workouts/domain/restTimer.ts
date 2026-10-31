import { failure, immutable, isMetricInteger, isWorkoutTimestamp, maxRestDuration, parseRestTimer, success, type DurationMilliseconds, type RestTimer, type WorkoutResult } from './workout';
export function restTimerRemaining(timer: RestTimer, now: string): WorkoutResult<DurationMilliseconds> {
  const parsed = parseRestTimer(timer); if (!parsed.ok) return parsed;
  if (!isWorkoutTimestamp(now) || now < parsed.value.updatedAt) return failure('invalidTimestamp');
  return success((timer.status === 'running' ? Math.max(0, Date.parse(timer.endsAt!) - Date.parse(now)) : timer.status === 'paused' ? timer.remaining! : 0) as DurationMilliseconds);
}
export function restTimerView(timer: RestTimer, now: string): WorkoutResult<Readonly<{ status: RestTimer['status']; remaining: DurationMilliseconds }>> {
  const remaining = restTimerRemaining(timer, now); return remaining.ok ? success(immutable({ status: timer.status === 'running' && remaining.value === 0 ? 'finished' : timer.status, remaining: remaining.value })) : remaining;
}
export function startRestTimer(id: string, duration: DurationMilliseconds, now: string): WorkoutResult<RestTimer> {
  if (!isWorkoutTimestamp(now)) return failure('invalidTimestamp');
  if (!isMetricInteger(duration) || duration > maxRestDuration) return failure('invalidValue', 'restDuration');
  const deadline = new Date(Date.parse(now) + duration).toISOString();
  return parseRestTimer({ id, duration, startedAt: now, updatedAt: now, status: duration === 0 ? 'finished' : 'running', ...(duration ? { endsAt: deadline } : {}) });
}
export function pauseRestTimer(timer: RestTimer, now: string): WorkoutResult<RestTimer> {
  const remaining = restTimerRemaining(timer, now); if (!remaining.ok) return remaining;
  if (timer.status !== 'running') return success(timer);
  return parseRestTimer({ id: timer.id, duration: timer.duration, startedAt: timer.startedAt, updatedAt: now, status: remaining.value ? 'paused' : 'finished', ...(remaining.value ? { remaining: remaining.value } : {}) });
}
export function resumeRestTimer(timer: RestTimer, now: string): WorkoutResult<RestTimer> {
  const remaining = restTimerRemaining(timer, now); if (!remaining.ok) return remaining;
  if (timer.status !== 'paused') return success(timer);
  return parseRestTimer({ id: timer.id, duration: timer.duration, startedAt: timer.startedAt, updatedAt: now, status: 'running', endsAt: new Date(Date.parse(now) + remaining.value).toISOString() });
}
export function skipRestTimer(timer: RestTimer, now: string): WorkoutResult<RestTimer> {
  const remaining = restTimerRemaining(timer, now); if (!remaining.ok) return remaining;
  if (timer.status === 'skipped' || timer.status === 'finished') return success(timer);
  return parseRestTimer({ id: timer.id, duration: timer.duration, startedAt: timer.startedAt, updatedAt: now, status: remaining.value ? 'skipped' : 'finished' });
}
