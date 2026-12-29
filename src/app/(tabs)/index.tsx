import { router } from 'expo-router';

import { useMeasurements } from '../../application/progress/measurements';
import { useWeightVisibility } from '../../application/settings/useWeightVisibility';
import { displayDay, series } from '../../features/progress/model/measurements';
import { useTodayOverview } from '../../application/today/useTodayOverview';
import { useDailyNutrition } from '../../application/nutrition/useDailyNutrition';
import { toNutritionOverview } from '../../features/nutrition';
import { useDailyWater } from '../../application/water/useDailyWater';
import { waterDefaults } from '../../features/water';
import { useOrangeWallet } from '../../application/rewards/useOrangeWallet';
import { useProfile } from '../../application/profile/useProfile';
import { TodayScreen } from '../../features/today/ui/TodayScreen';

export default function TodayRoute() {
  const wallet = useOrangeWallet();
  const overview = useTodayOverview();
  const water = useDailyWater();
  const nutrition = useDailyNutrition();
  const profile = useProfile();
  const { rows, today } = useMeasurements();
  const { visible } = useWeightVisibility();
  const weights = visible ? series(rows ?? [], 'weight', today) : [];
  const last = weights[weights.length - 1], prior = weights[weights.length - 2];
  const weight = last ? {
    kg: last.value / 1000, date: displayDay(last.day),
    changeKg: prior ? (last.value - prior.value) / 1000 : null,
    since: prior ? displayDay(prior.day) : null,
  } : null;
  return (
    <>
      <TodayScreen
        model={{ ...overview, name: profile.value?.displayName ?? null, weight, nutrition: nutrition.view ? toNutritionOverview(nutrition.view) : null, orangeBalance: wallet.balance, water: {
          consumedMl: water.record?.consumedMl ?? null,
          targetMl: water.record?.goalMl ?? null,
          portionMl: waterDefaults.portionMl,
        } }}
        onOpenNutrition={() => router.navigate('/nutrition')}
        nutritionUnavailable={nutrition.status === 'error'}
        onReloadNutrition={() => void nutrition.refresh()}
        waterIssue={water.issue}
        onReloadWater={() => void water.refresh()}
        onOpenProfile={() => router.push('/profile')}
        onOpenSettings={() => router.push('/settings')}
        onOpenProgress={() => router.navigate({ pathname: '/progress', params: { section: 'body' } })}
        onOpenWorkouts={() => overview.hasActiveWorkout ? router.push('/active-workout') : router.navigate('/workouts')}
        onOpenDesignSystem={__DEV__ ? () => router.push('/design-system') : undefined}
        onAddWater={() => { void water.addWater(waterDefaults.portionMl); }}
        onRemoveWater={() => { void water.removeWater(waterDefaults.portionMl); }}
      />
    </>
  );
}
