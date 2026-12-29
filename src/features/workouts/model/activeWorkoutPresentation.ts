import { workoutText } from './workoutText';
import { currentLocale } from '../../../shared/i18n/locale';
import { distanceFromMeters, distanceToMeters, durationFromSeconds, durationToSeconds, isMetricInteger, parseCompletedSet, weightFromKilograms, weightToKilograms,
  type ExecutionSet, type WorkoutSession, type WorkoutSessionExercise, type WorkoutResult } from '../domain/workout';
import type { ResultMeasurements } from '../domain/workoutExecution';
import { setInputs, targetFields, type SetInputs, type TargetField } from './workoutBuilder';
export type ActiveSetErrors = Partial<Record<TargetField, string>>;
const decimal = (r: WorkoutResult<string>) => r.ok ? r.value.replace('.', currentLocale() === 'en' ? '.' : ',') : '';
export function activeSetInputs(entry: WorkoutSessionExercise, slot: ExecutionSet): SetInputs {
  const result = entry.sets.find(set => set.id === slot.resultSetId);
  if (result) return setInputs({ id: slot.id, order: slot.order, targetReps: result.reps, targetWeight: result.weight, targetDuration: result.duration, targetDistance: result.distance });
  return setInputs(entry.plannedSets.find(set => set.id === slot.id) ?? { id: slot.id, order: slot.order });
}
export function parseActiveSetInputs(inputs: SetInputs, tracking: WorkoutSessionExercise['trackingType']): { ok: true; value: ResultMeasurements } | { ok: false; errors: ActiveSetErrors } {
  const errors: ActiveSetErrors = {}, values: Record<string, number> = {};
  for (const field of targetFields(tracking)) {
    const text = inputs[field].trim(); if (!text) continue;
    if (field === 'reps') { const value = /^\d+$/.test(text) ? Number(text) : NaN; if (!isMetricInteger(value)) errors.reps = workoutText("Целое число от 0."); else values.reps = value; }
    else { const input = text.replace(',', '.'); const value = field === 'weight' ? weightFromKilograms(input) : field === 'duration' ? durationFromSeconds(input) : distanceFromMeters(input);
      if (!value.ok) errors[field] = workoutText("От 0, до 3 знаков после запятой."); else values[field] = value.value; }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const parsed = parseCompletedSet({ id: 'preview', order: 0, ...values }, tracking);
  if (!parsed.ok) return { ok: false, errors: tracking === 'duration'
    ? { duration: workoutText('Укажите время или дистанцию.') }
    : { reps: workoutText('Укажите повторы.') } };
  const { id: _id, order: _order, completedAt: _at, ...measurements } = parsed.value; return { ok: true, value: measurements };
}
export function formatWorkoutClock(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000)), h = Math.floor(seconds / 3600), m = Math.floor(seconds % 3600 / 60), s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
function spokenTimeUnit(value: number, forms: readonly [string, string, string]): string {
  if (currentLocale() === 'en') return value + ' ' + forms[value === 1 ? 0 : 1];
  const last = value % 10;
  const lastTwo = value % 100;
  if (lastTwo >= 11 && lastTwo <= 14) return `${value} ${forms[2]}`;
  if (last === 1) return `${value} ${forms[0]}`;
  if (last >= 2 && last <= 4) return `${value} ${forms[1]}`;
  return `${value} ${forms[2]}`;
}

export function spokenWorkoutDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const remainder = seconds % 60;
  const parts: string[] = [];
  if (hours) parts.push(spokenTimeUnit(hours, [workoutText("час"), workoutText("часа"), workoutText("часов")]));
  if (minutes) parts.push(spokenTimeUnit(minutes, [workoutText("минута"), workoutText("минуты"), workoutText("минут")]));
  if (remainder || parts.length === 0) parts.push(spokenTimeUnit(remainder, [workoutText("секунда"), workoutText("секунды"), workoutText("секунд")]));
  return parts.join(', ');
}

export const elapsedWorkoutTime = (session: WorkoutSession, now: string) => Math.max(0, Date.parse(session.completedAt ?? session.cancelledAt ?? now) - Date.parse(session.startedAt));
export function workoutProgress(session: WorkoutSession) {
  const sets = session.execution?.exercises.flatMap(entry => entry.sets) ?? [], completed = sets.filter(set => set.status === 'completed').length, skipped = sets.filter(set => set.status === 'skipped').length;
  return { total: sets.length, completed, skipped, pending: sets.length - completed - skipped,
    completedExercises: session.execution?.exercises.filter(entry => entry.sets.some(set => set.status === 'completed') && entry.sets.every(set => set.status !== 'pending')).length ?? 0 };
}
export function formatRecordedSet(set: ResultMeasurements): string {
  return [set.reps !== undefined ? workoutText("$1 повт.", set.reps) : '', set.weight !== undefined ? workoutText("$1 кг", decimal(weightToKilograms(set.weight))) : '', set.duration !== undefined ? workoutText("$1 с", decimal(durationToSeconds(set.duration))) : '', set.distance !== undefined ? workoutText("$1 м", decimal(distanceToMeters(set.distance))) : ''].filter(Boolean).join(' · ');
}
export function activeWorkoutError(failure: Extract<WorkoutResult<never>, { ok: false }>): string {
  if (failure.error === 'writeUncertain') return workoutText("Сохранение не подтверждено. Перезапустите приложение и проверьте тренировку. Введённые значения остаются здесь.");
  if (failure.error === 'conflict') return workoutText("Данные тренировки изменились. Ваш ввод остаётся здесь. Обновите данные, чтобы продолжить.");
  if (failure.error === 'corruptData' || failure.error === 'unsupportedSchema') return workoutText("Не удалось открыть тренировку. Данные не изменены. Обратитесь в поддержку.");
  if (failure.path === 'unsavedValues') return workoutText("Сначала запишите введённые значения или сбросьте их в подходе.");
  if (failure.path === 'emptyCompletion') return workoutText("Запишите хотя бы один подход перед завершением.");
  if (failure.error === 'invalidTimestamp') return workoutText("Проверьте дату и время устройства. Результаты не изменены.");
  if (failure.error === 'limitExceeded') return workoutText("Достигнут лимит подходов. Записанные результаты сохранены.");
  return workoutText("Не удалось выполнить действие. Ваш ввод остаётся здесь. Попробуйте ещё раз.");
}
