import { StyleSheet, View } from 'react-native';

import { tokens } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Card } from '../../../shared/ui/Card';
import { MacroSummary } from '../../nutrition/ui/MacroSummary';
import { ProgressBar } from '../../../shared/ui/ProgressBar';
import type { TodayViewModel } from '../model/TodayViewModel';
import type { TodayCopy, TodayFormatters } from '../model/messages';

type Props = Pick<TodayViewModel, 'nutrition'> & { copy: TodayCopy; format: TodayFormatters };

export function CaloriesCard({ nutrition, copy, format }: Props) {
  const calories = nutrition?.calories;
  const balance = nutrition?.calorieBalance;
  const balanceLabel = copy[balance?.kind ?? 'remaining'];
  const display = (value: number | undefined | null) => value === undefined || value === null ? '—' : format.number(value);

  return (
    <Card testID="today-calories">
      <View style={styles.content}>
        <View style={styles.heading}>
          <AppText variant="cardTitle">{copy.calories}</AppText>
          <AppText variant="caption" tone="textSecondary">{copy.target} {display(calories?.target)} {copy.kcal}</AppText>
        </View>
        <View style={styles.balance}>
          <View style={styles.consumed} accessible accessibilityLabel={`${display(calories?.consumed)} ${copy.consumed}`}>
            <AppText variant="display" maxFontSizeMultiplier={tokens.accessibility.headingTextScale}>{display(calories?.consumed)}</AppText>
            <AppText variant="bodySecondary" tone="textSecondary">{copy.consumed}</AppText>
          </View>
          <View style={styles.remaining} accessible accessibilityLabel={`${balanceLabel} ${display(balance?.kcal)} ${copy.kcal}`}>
            <AppText variant="caption" tone="textSecondary">{balanceLabel}</AppText>
            <AppText variant="sectionTitle" tone="primaryText">{display(balance?.kcal)}</AppText>
            <AppText variant="caption" tone="textSecondary">{copy.kcal}</AppText>
          </View>
        </View>
        {calories && calories.target > 0 && (
          <ProgressBar value={calories.consumed / calories.target} label={copy.calories} testID="today-calorie-progress" />
        )}
        <MacroSummary macros={nutrition?.macros} number={format.number} copy={copy} scope="today" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { gap: tokens.spacing.md },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing.sm },
  balance: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: tokens.spacing.lg },
  consumed: { gap: tokens.spacing.xs, flexShrink: 1 },
  remaining: { alignItems: 'flex-end', gap: tokens.spacing.xs },
});
