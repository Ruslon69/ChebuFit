import { isWaterGoalMl, type LocalDateKey, type WaterService } from '../../features/water';

/** Freeze today's existing goal before changing the default for later days. */
export async function saveFutureWaterGoal(water: Pick<WaterService, 'getDay' | 'setDefaultGoal'>, goalMl: number, today: LocalDateKey) {
  if (!isWaterGoalMl(goalMl)) return { ok: false, error: 'invalidGoal' } as const;
  const current = await water.getDay(today);
  if (!current.ok) return current;
  return water.setDefaultGoal(goalMl);
}
