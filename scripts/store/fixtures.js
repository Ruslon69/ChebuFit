// Copied into the isolated simulator target only. No diary storage or network calls.
import { Settings } from 'react-native';
import { calculateNutritionSummary } from './features/nutrition/domain/nutrition';
import { toNutritionOverview } from './features/nutrition/model/NutritionOverview';
import { activeSetInputs } from './features/workouts/model/activeWorkoutPresentation';
import { startRestTimer } from './features/workouts/domain/restTimer';
import { getLocalDateKey } from './shared/utils/localCalendar';

const request = Settings.get('ChebuStoreShot') || 'ru-today';
export const [locale, scene] = request.split('-');
const text = (ru, en) => locale === 'en' ? en : ru;
const day = getLocalDateKey(new Date());
const nutrients = (kcal, protein, fat, carbs) => ({
  energyCentiKcal: kcal * 100, proteinMg: protein * 1000, fatMg: fat * 1000, carbsMg: carbs * 1000,
});
const targets = nutrients(2100, 115, 72, 248);
const foods = [
  ['breakfast', 'Овсянка с ягодами', 'Oatmeal with berries', 250, 128, 4, 4, 19],
  ['breakfast', 'Греческий йогурт', 'Greek yogurt', 150, 100, 9, 4, 7],
  ['lunch', 'Рис с курицей и овощами', 'Chicken and vegetable rice', 350, 158, 12, 6, 14],
  ['snacks', 'Апельсин', 'Orange', 200, 46, 1, 0, 11],
  ['snacks', 'Миндаль', 'Almonds', 30, 580, 21, 50, 12],
];
const entries = foods.map(([meal, ru, en, grams, ...values], index) => ({
  id: 'example-' + index, meal, localDate: day, quantity: { unit: 'g', milliGrams: grams * 1000 },
  food: { foodId: 'food-' + index, name: text(ru, en), basis: 'per100g', nutrients: nutrients(...values) },
}));
export const view = { diary: { localDate: day, entries }, targets, summary: calculateNutritionSummary(entries, targets).value };
export const overview = {
  greeting: 'afternoon', name: text('Анна', 'Anna'), date: new Date().toISOString(), orangeBalance: 42,
  nutrition: toNutritionOverview(view), water: { consumedMl: 1500, targetMl: 2000, portionMl: 250 },
  weight: null, workout: null, workoutState: 'ready',
};
export const measurements = {
  today: day, error: false,
  rows: [68400, 68100, 68200, 67700, 67500, 67600, 67300, 66900, 67000, 66800, 66600].map((value, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (10 - i) * 3);
    return { day: getLocalDateKey(date), metric: 'weight', value };
  }),
};

const at = seconds => new Date(Date.UTC(2026, 5, 1, 9, 0, seconds)).toISOString();
export const now = at(12 * 60 + 24);
const ids = ['dumbbell-bench-press', 'incline-dumbbell-press', 'push-up'];
const exercises = ids.map((exerciseId, order) => ({
  id: 'exercise-' + order, exerciseId, order, trackingType: order === 2 ? 'reps' : 'weightReps',
  plannedSets: [0, 1, 2].map(n => ({
    id: 'plan-' + order + '-' + n, order: n, targetReps: 10, ...(order < 2 && { targetWeight: 12000 }),
  })),
  sets: order ? [] : [{ id: 'result', order: 0, reps: 10, weight: 12000, completedAt: at(720) }],
}));
const forms = {};
const execution = {
  schemaVersion: 1, timer: startRestTimer('rest', 90000, at(720)).value, restDuration: 90000,
  exercises: exercises.map(entry => ({
    exerciseInstanceId: entry.id,
    sets: entry.plannedSets.map(({ id, order }) => {
      const completed = !entry.order && !order;
      const slot = { id, order, source: 'planned', status: completed ? 'completed' : 'pending',
        ...(completed && { resultSetId: 'result' }) };
      const inputs = activeSetInputs(entry, slot);
      forms[id] = { inputs, baseline: inputs, editing: false, errors: {} };
      return slot;
    }),
  })),
};
const session = { id: 'session', name: text('Верх тела', 'Upper body'), status: 'inProgress', startedAt: at(0), exercises, execution };
const snapshot = {
  phase: 'ready', active: { session, busy: false, blocked: false }, forms, selectedExerciseId: exercises[0].id,
  actionBusy: false, failure: null, draftStatus: 'idle',
};
export const readWorkout = () => snapshot;
