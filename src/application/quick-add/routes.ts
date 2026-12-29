import { getLocalDateKey } from '../../shared/utils/localCalendar';
import type { MealType } from '../../features/nutrition';

/** The add screen retains its editable meal selector; nothing is logged on navigation. */
export function quickFoodRoute(action: 'food' | 'barcode', now: Date) {
  const hour = now.getHours();
  const meal: MealType = hour < 5 || hour >= 21 ? 'snacks' : hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 21 ? 'dinner' : 'snacks';
  return { pathname: action === 'food' ? '/add-food' as const : '/scan-food' as const, params: { date: getLocalDateKey(now), meal } };
}
