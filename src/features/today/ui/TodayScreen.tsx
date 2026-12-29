import type { ReactElement } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { WaterIssue } from '../../water/model/dailyWater';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';

import { mascotAssets } from '../../../shared/assets/mascot';
import { useLocale } from '../../../shared/i18n/useMessages';
import { tokens } from '../../../shared/theme/tokens';
import { Screen } from '../../../shared/ui/Screen';
import type { TodayViewModel } from '../model/TodayViewModel';
import { createTodayFormatters, getTodayMessages } from '../model/messages';
import { CaloriesCard } from './CaloriesCard';
import { MealsOverview, WaterCard, WeightCard, WorkoutCard } from './DailyOverview';
import { TodayHeader } from './TodayHeader';

type TodayScreenProps = {
  model: TodayViewModel;
  onOpenNutrition: () => void;
  onOpenProgress: () => void;
  onOpenWorkouts: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenDesignSystem?: () => void;
  headerArtwork?: ReactElement;
  onAddWater: () => void;
  onRemoveWater: () => void;
  waterIssue: WaterIssue | null;
  nutritionUnavailable: boolean;
  onReloadWater: () => void;
  onReloadNutrition: () => void;
};

export function TodayScreen({ model, onOpenNutrition, onOpenProgress, onOpenWorkouts, onOpenProfile, onOpenSettings, onOpenDesignSystem,
  headerArtwork, onAddWater, onRemoveWater, waterIssue, nutritionUnavailable, onReloadWater, onReloadNutrition }: TodayScreenProps) {
  const locale = useLocale();
  const copy = getTodayMessages(locale);
  const format = createTodayFormatters(locale);
  const hydrated = model.water.consumedMl !== null && model.water.targetMl !== null
    && model.water.targetMl > 0 && model.water.consumedMl >= model.water.targetMl;
  const pose = model.workout?.active ? 'workout' : hydrated ? 'success' : 'greeting';
  const unavailable = (title: string, message: string, reload: () => void) => (
    <Card>
      <View style={{ gap: tokens.spacing.md }}>
        <AppText variant="cardTitle">{title}</AppText>
        <AppText accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</AppText>
        <Button label={copy.reload} accessibilityLabel={copy.reload + ' · ' + title} variant="secondary" onPress={reload} />
      </View>
    </Card>
  );

  return (
    <Screen scroll edges={['top', 'left', 'right']} testID="today-screen" contentContainerStyle={styles.page}>
      <TodayHeader
        greeting={copy.greetings[model.greeting]}
        name={model.name}
        date={format.date(model.date)}
        profileLabel={copy.profile}
        settingsLabel={copy.settings}
        onOpenSettings={onOpenSettings}
        orangeBalance={model.orangeBalance === null ? '—' : format.number(model.orangeBalance)}
        orangeBalanceLabel={model.orangeBalance === null ? copy.orangeBalanceUnavailable : copy.orangeBalanceLabel(model.orangeBalance, format.number(model.orangeBalance))}
        onOpenProfile={onOpenProfile}
        onOpenDesignSystem={onOpenDesignSystem}
        artwork={headerArtwork ?? (
          <Image
            source={mascotAssets[pose]}
            resizeMode="contain"
            accessible={false}
            style={styles.mascot}
            testID="today-mascot"
          />
        )}
      />
      {nutritionUnavailable ? unavailable(copy.calories, copy.nutritionReadError, onReloadNutrition)
        : <CaloriesCard nutrition={model.nutrition} copy={copy} format={format} />}
      {waterIssue ? unavailable(copy.water, waterIssue === 'write' ? copy.waterWriteError : copy.waterReadError, onReloadWater)
        : <WaterCard water={model.water} onAdd={onAddWater} onRemove={onRemoveWater} copy={copy} format={format} />}
      <MealsOverview meals={model.nutrition?.meals ?? null} onOpen={onOpenNutrition} copy={copy} format={format} />
      <WorkoutCard workout={model.workout} workoutState={model.workoutState} onStart={onOpenWorkouts} copy={copy} />
      {model.weight && <WeightCard weight={model.weight} onOpen={onOpenProgress} copy={copy} format={format} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingTop: tokens.spacing.md, gap: tokens.spacing.lg },
  mascot: { width: '100%', height: '100%' },
});
