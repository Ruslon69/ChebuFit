import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { ProgressBar } from '../../../shared/ui/ProgressBar';
import type { NutritionOverview } from '../model/NutritionOverview';
import type { NutritionCopy } from '../model/messages';

type Props = {
  macros: NutritionOverview['macros'] | undefined;
  copy: Pick<NutritionCopy, 'macros' | 'grams'>;
  number: (amount: number) => string;
  scope: 'today' | 'nutrition';
};

const ids = ['protein', 'fat', 'carbs'] as const;

export function MacroSummary({ macros, copy, number, scope }: Props) {
  const { width, fontScale } = useWindowDimensions();
  // Switch all three columns together. A single wrapped column can look like a different total.
  const stacked = width < 375 || fontScale > 1.12 ||
    macros?.some(({ consumed, target }) => number(consumed).length + number(target).length > 6);
  return (
    <View style={[styles.group, stacked && styles.stacked]}>
      {ids.map(id => {
        const macro = macros?.find(item => item.id === id);
        const consumed = macro ? number(macro.consumed) : '—';
        const target = macro ? number(macro.target) : '—';
        const label = `${copy.macros[id]}, ${consumed} / ${target} ${copy.grams}`;
        return (
          <View key={id} style={[styles.item, !stacked && styles.column]} testID={`${scope}-macro-${id}`}>
            <View accessible accessibilityLabel={label} style={[styles.values, stacked && styles.row]}>
              <AppText variant="bodySecondary" tone="textSecondary">{copy.macros[id]}</AppText>
              <AppText variant="label" style={styles.amount}>
                {consumed}<AppText variant="caption" tone="textSecondary"> / {target} {copy.grams}</AppText>
              </AppText>
            </View>
            {!!macro && macro.target > 0 && (
              <ProgressBar value={macro.consumed / macro.target} label={copy.macros[id]} tone={id} />
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', gap: t.spacing.md },
  stacked: { flexDirection: 'column' },
  item: { gap: t.spacing.sm },
  column: { flex: 1, minWidth: 0 },
  values: { gap: t.spacing.xs, flexGrow: 1, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap' },
  amount: { fontVariant: ['tabular-nums'] },
});
