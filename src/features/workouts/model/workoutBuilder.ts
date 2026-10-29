import type { Exercise, ExerciseTrackingType } from '../domain/exercise';
import { durationFromSeconds, durationToSeconds, distanceFromMeters, distanceToMeters, weightFromKilograms, weightToKilograms,
  isMetricInteger, isWorkoutDescription, isWorkoutText, parseWorkoutTemplate, type PlannedSet, type PlannedSetTargets, type WorkoutResult, type WorkoutTemplate } from '../domain/workout';
import { updatePlannedSet, type WorkoutExerciseLookup } from '../domain/workoutOperations';

export type TargetField = 'reps' | 'weight' | 'duration' | 'distance';
export type SetInputs = Readonly<Record<TargetField, string>>;
export type BuilderDraft = Readonly<{ template: WorkoutTemplate; name: string; description: string; inputs: Readonly<Record<string, SetInputs>> }>;
export type BuilderErrors = Readonly<Record<string, string>>;
export type WorkoutFailure = Extract<WorkoutResult<never>, { ok: false }>;
const decimal = (result: WorkoutResult<string>) => result.ok ? result.value.replace('.', ',') : '';
export function setInputs(set: PlannedSet): SetInputs {
  return { reps: set.targetReps === undefined ? '' : String(set.targetReps), weight: set.targetWeight === undefined ? '' : decimal(weightToKilograms(set.targetWeight)),
    duration: set.targetDuration === undefined ? '' : decimal(durationToSeconds(set.targetDuration)), distance: set.targetDistance === undefined ? '' : decimal(distanceToMeters(set.targetDistance)) };
}
export function builderDraft(template: WorkoutTemplate, isNew = false): BuilderDraft {
  return { template, name: isNew ? '' : template.name, description: template.description ?? '',
    inputs: Object.fromEntries(template.exercises.flatMap(entry => entry.plannedSets.map(set => [set.id, setInputs(set)]))) };
}
export function draftFingerprint(draft: BuilderDraft): string {
  return JSON.stringify({ name: draft.name, description: draft.description,
    exercises: draft.template.exercises.map(entry => ({ id: entry.id, exerciseId: entry.exerciseId, notes: entry.notes,
      sets: entry.plannedSets.map(set => ({ id: set.id, inputs: draft.inputs[set.id] })) })) });
}
export const targetFields = (tracking: ExerciseTrackingType): readonly TargetField[] => tracking === 'duration' ? ['duration', 'distance', 'weight'] : ['reps', 'weight'];
export const targetLabels: Readonly<Record<TargetField, string>> = { reps: 'Повторы', weight: 'Вес, кг', duration: 'Время, сек', distance: 'Дистанция, м' };
export function validateBuilder(draft: BuilderDraft, now: string, catalog: WorkoutExerciseLookup): { ok: true; value: WorkoutTemplate } | { ok: false; errors: BuilderErrors } {
  const errors: Record<string, string> = {}, name = draft.name.trim(), description = draft.description.replace(/\r\n?/g, '\n').trim();
  if (!name) errors.name = 'Как назовём тренировку?';
  else if (!isWorkoutText(name, 120)) errors.name = 'До 120 символов, одной строкой.';
  if (description && !isWorkoutDescription(description)) errors.description = 'До 2000 символов, обычным текстом.';
  let value = draft.template;
  for (const entry of draft.template.exercises) {
    const exercise = catalog.getById(entry.exerciseId);
    if (!exercise) { errors.form = 'Уберите недоступное упражнение.'; continue; }
    for (const set of entry.plannedSets) {
      const input = draft.inputs[set.id], targets: { -readonly [K in keyof PlannedSetTargets]: PlannedSetTargets[K] } = { targetReps: undefined, targetWeight: undefined, targetDuration: undefined, targetDistance: undefined };
      for (const field of targetFields(exercise.trackingType)) {
        const text = input[field].trim(); if (!text) continue;
        if (field === 'reps') {
          const reps = /^\d+$/.test(text) ? Number(text) : NaN;
          if (!isMetricInteger(reps)) errors[`${set.id}.${field}`] = 'Введите целое число от 0.'; else targets.targetReps = reps;
        } else {
          const normalized = text.replace(',', '.');
          const parsed = field === 'weight' ? weightFromKilograms(normalized) : field === 'duration' ? durationFromSeconds(normalized) : distanceFromMeters(normalized);
          if (!parsed.ok) errors[`${set.id}.${field}`] = 'От 0, до 3 знаков после запятой.';
          else if (field === 'weight') targets.targetWeight = parsed.value as NonNullable<PlannedSetTargets['targetWeight']>;
          else if (field === 'duration') targets.targetDuration = parsed.value as NonNullable<PlannedSetTargets['targetDuration']>;
          else targets.targetDistance = parsed.value as NonNullable<PlannedSetTargets['targetDistance']>;
        }
      }
      if (!targetFields(exercise.trackingType).some(field => errors[`${set.id}.${field}`])) {
        const changed = updatePlannedSet(value, entry.id, set.id, targets, now, catalog);
        if (changed.ok) value = changed.value; else errors.form = 'Проверьте цели подходов.';
      }
    }
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  const parsed = parseWorkoutTemplate({ ...value, name, description: description || undefined, updatedAt: now });
  return parsed.ok ? parsed : { ok: false, errors: { form: 'Проверьте поля и дату устройства.' } };
}
export function workoutErrorMessage(error: WorkoutFailure['error'], action: 'load' | 'save' | 'delete' = 'save'): string {
  if (error === 'writeUncertain') return action === 'save' ? 'Перезапустите приложение и проверьте тренировку. До перезапуска сохранить нельзя. Правки остаются здесь.' : 'Перезапустите приложение и проверьте список тренировок. Изменения пока недоступны.';
  if (error === 'corruptData') return 'Не удалось открыть тренировки. Данные не изменены. Обратитесь в поддержку.';
  if (error === 'unsupportedSchema') return 'Обновите приложение, чтобы открыть тренировки. Данные не изменены.';
  if (error === 'conflict') return action === 'save' ? 'Тренировка изменилась. Правки остаются здесь. Откройте её заново.' : 'Тренировка изменилась. Обновите список и попробуйте снова.';
  if (error === 'notFound') return action === 'save' ? 'Тренировка удалена. Ваши правки остаются здесь.' : 'Эта тренировка уже удалена.';
  if (error === 'limitExceeded') return 'Достигнут лимит. Данные не изменены.';
  return action === 'load' ? 'Не удалось загрузить тренировки. Попробуйте ещё раз.' : action === 'delete' ? 'Не удалось удалить тренировку. Попробуйте ещё раз.' : 'Не удалось сохранить. Попробуйте ещё раз — правки остаются здесь.';
}
export function formatTemplateDate(value: string): string { return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(value)); }
export function exerciseCount(count: number): string {
  const ending = count % 100 >= 11 && count % 100 <= 14 ? 'упражнений' : count % 10 === 1 ? 'упражнение' : count % 10 >= 2 && count % 10 <= 4 ? 'упражнения' : 'упражнений';
  return `${count} ${ending}`;
}
export const exerciseName = (exercise: Exercise) => exercise.content.ru.name;
