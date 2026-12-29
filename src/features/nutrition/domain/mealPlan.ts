import { isMealType } from './nutrition';
import { mealTypes, type DailyNutritionDiary, type MealType } from './types';

export function normalizeMealPlan(input: unknown): readonly MealType[] | null {
  if (!Array.isArray(input) || input.length > mealTypes.length || !input.every(isMealType)) return null;
  const meals = mealTypes.filter(meal => input.includes(meal));
  return meals.length === input.length ? meals : null;
}

export function mealPlanProgress(diary: DailyNutritionDiary, meals: readonly MealType[]) {
  const logged = new Set(diary.entries.filter(entry => entry.food.source?.provider !== 'chebufit-demo').map(entry => entry.meal));
  return { meals, missing: meals.filter(meal => !logged.has(meal)) };
}
