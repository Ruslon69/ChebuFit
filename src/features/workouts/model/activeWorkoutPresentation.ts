import { distanceFromMeters, distanceToMeters, durationFromSeconds, durationToSeconds, isMetricInteger, parseCompletedSet, weightFromKilograms, weightToKilograms,
  type ExecutionSet, type WorkoutSession, type WorkoutSessionExercise, type WorkoutResult } from '../domain/workout';
import type { ResultMeasurements } from '../domain/workoutExecution';
import { setInputs, targetFields, type SetInputs, type TargetField } from './workoutBuilder';
export type ActiveSetErrors = Partial<Record<TargetField, string>>;
const decimal = (r: WorkoutResult<string>) => r.ok ? r.value.replace('.', ',') : '';
export function activeSetInputs(entry: WorkoutSessionExercise, slot: ExecutionSet): SetInputs {
  const result = entry.sets.find(set => set.id === slot.resultSetId);
  if (result) return setInputs({ id: slot.id, order: slot.order, targetReps: result.reps, targetWeight: result.weight, targetDuration: result.duration, targetDistance: result.distance });
  return setInputs(entry.plannedSets.find(set => set.id === slot.id) ?? { id: slot.id, order: slot.order });
}
export function parseActiveSetInputs(inputs: SetInputs, tracking: WorkoutSessionExercise['trackingType']): { ok: true; value: ResultMeasurements } | { ok: false; errors: ActiveSetErrors } {
  const errors: ActiveSetErrors = {}, values: Record<string, number> = {};
  for (const field of targetFields(tracking)) {
    const text = inputs[field].trim(); if (!text) continue;
    if (field === 'reps') { const value = /^\d+$/.test(text) ? Number(text) : NaN; if (!isMetricInteger(value)) errors.reps = 'Целое число от 0.'; else values.reps = value; }
    else { const input = text.replace(',', '.'); const value = field === 'weight' ? weightFromKilograms(input) : field === 'duration' ? durationFromSeconds(input) : distanceFromMeters(input);
      if (!value.ok) errors[field] = 'От 0, до 3 знаков после запятой.'; else values[field] = value.value; }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const parsed = parseCompletedSet({ id: 'preview', order: 0, ...values }, tracking);
  if (!parsed.ok) return { ok: false, errors: tracking === 'duration' ? { duration: 'Укажите время или дистанцию.' } : { reps: 'Укажите повторы.' } };
  const { id: _id, order: _order, completedAt: _at, ...measurements } = parsed.value; return { ok: true, value: measurements };
}
export function formatWorkoutClock(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000)), h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
export const elapsedWorkoutTime = (session: WorkoutSession, now: string) => Math.max(0, Date.parse(session.completedAt ?? session.cancelledAt ?? now) - Date.parse(session.startedAt));
export function workoutProgress(session: WorkoutSession) {
  const sets = session.execution?.exercises.flatMap(entry => entry.sets) ?? [], completed = sets.filter(set => set.status === 'completed').length, skipped = sets.filter(set => set.status === 'skipped').length;
  return { total: sets.length, completed, skipped, pending: sets.length - completed - skipped,
    completedExercises: session.execution?.exercises.filter(entry => entry.sets.some(set => set.status === 'completed') && entry.sets.every(set => set.status !== 'pending')).length ?? 0 };
}
export function formatRecordedSet(set: ResultMeasurements): string {
  return [set.reps !== undefined ? `${set.reps} повт.` : '', set.weight !== undefined ? `${decimal(weightToKilograms(set.weight))} кг` : '', set.duration !== undefined ? `${decimal(durationToSeconds(set.duration))} с` : '', set.distance !== undefined ? `${decimal(distanceToMeters(set.distance))} м` : ''].filter(Boolean).join(' · ');
}
export function activeWorkoutError(failure: Extract<WorkoutResult<never>, { ok: false }>): string {
  if (failure.error === 'writeUncertain') return 'Сохранение не подтверждено. Перезапустите приложение и проверьте тренировку. Введённые значения остаются здесь.';
  if (failure.error === 'conflict') return 'Данные тренировки изменились. Ваш ввод остаётся здесь. Обновите данные, чтобы продолжить.';
  if (failure.error === 'corruptData' || failure.error === 'unsupportedSchema') return 'Не удалось открыть тренировку. Данные не изменены. Обратитесь в поддержку.';
  if (failure.path === 'unsavedValues') return 'Сначала запишите введённые значения или сбросьте их в подходе.';
  if (failure.path === 'emptyCompletion') return 'Запишите хотя бы один подход перед завершением.';
  if (failure.error === 'invalidTimestamp') return 'Проверьте дату и время устройства. Результаты не изменены.';
  if (failure.error === 'limitExceeded') return 'Достигнут лимит подходов. Записанные результаты сохранены.';
  return 'Не удалось выполнить действие. Ваш ввод остаётся здесь. Попробуйте ещё раз.';
}
