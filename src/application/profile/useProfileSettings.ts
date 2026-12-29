import { useCallback, useEffect, useRef, useState } from 'react';
import type { MealType, NutritionTargets } from '../../features/nutrition';
import type { SettingValue } from '../../features/profile/model/settings';
import { nutritionService } from '../nutrition/nutrition';
import { waterService } from '../water/water';
import { profileService } from './profile';
import { useProfile } from './useProfile';
import { saveFutureWaterGoal } from './saveWaterGoal';
import { getLocalDateKey } from '../../shared/utils/localCalendar';

export function useProfileSettings() {
  const profile = useProfile();
  const [nutrition, setNutrition] = useState<SettingValue<NutritionTargets>>({ status: 'loading', value: null });
  const [plan, setPlan] = useState<SettingValue<readonly MealType[]>>({ status: 'loading', value: null });
  const planGeneration = useRef(0);
  const [water, setWater] = useState<SettingValue<number>>({ status: 'loading', value: null });
  const [revision, setRevision] = useState(0);
  const mounted = useRef(false);
  const nutritionGeneration = useRef(0), waterGeneration = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    const foodRequest = ++nutritionGeneration.current, waterRequest = ++waterGeneration.current;
    const planRequest = ++planGeneration.current;
    void nutritionService.getPlannedMeals().then(result => {
      if (!active || planRequest !== planGeneration.current) return;
      setPlan(result.ok ? { status: 'ready', value: result.value } : { status: 'error', value: null });
    });
    void nutritionService.getTargets().then(food => {
      if (!active || foodRequest !== nutritionGeneration.current) return;
      setNutrition(food.ok ? { status: 'ready', value: food.value } : { status: 'error', value: null });
    });
    void waterService.getDefaultGoal().then(hydration => {
      if (!active || waterRequest !== waterGeneration.current) return;
      setWater(hydration.ok ? { status: 'ready', value: hydration.value } : { status: 'error', value: null });
    });
    return () => { active = false; };
  }, [revision]);
  const retry = useCallback(() => { void profile.refresh(); setRevision(value => value + 1); }, [profile.refresh]);
  const saveNutrition = useCallback(async (targets: NutritionTargets) => {
    nutritionGeneration.current++;
    const result = await nutritionService.setTargets(targets);
    if (result.ok && mounted.current) setNutrition({ status: 'ready', value: result.value });
    return result;
  }, []);
  const saveWater = useCallback(async (goalMl: number) => {
    waterGeneration.current++;
    const result = await saveFutureWaterGoal(waterService, goalMl, getLocalDateKey(new Date()));
    if (result.ok && mounted.current) setWater({ status: 'ready', value: result.value });
    return result;
  }, []);
  const savePlan = useCallback(async (meals: readonly MealType[]) => {
    planGeneration.current++;
    const result = await nutritionService.setPlannedMeals(meals);
    if (result.ok && mounted.current) setPlan({ status: 'ready', value: result.value });
    return result;
  }, []);
  return { profile, nutrition, plan, savePlan, water, retry, saveNutrition, saveWater, saveProfile: (value: { displayName: string | null }) => profileService.setDisplayName(value.displayName ?? '') };
}
