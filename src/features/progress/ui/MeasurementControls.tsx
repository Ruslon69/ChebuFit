import { Pressable, StyleSheet, View } from 'react-native';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { useMeasurementCopy } from '../model/copy';
import { metrics, type Metric } from '../model/measurements';

export function Choice({ selected, label, onPress, disabled }: {
  selected: boolean; label: string; onPress: () => void; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.item, selected && styles.selected, pressed && styles.pressed]}>
      <AppText variant="label" maxFontSizeMultiplier={t.accessibility.controlTextScale} align="center"
        style={selected && styles.selectedText} tone={selected ? 'primaryText' : 'textSecondary'}>{label}</AppText>
    </Pressable>
  );
}

export function MetricSelector({ metric, onSelect, disabled }: {
  metric: Metric; onSelect: (metric: Metric) => void; disabled?: boolean;
}) {
  const { copy } = useMeasurementCopy();
  return <View style={styles.row}>{metrics.map(key =>
    <Choice key={key} label={copy[key]} selected={key === metric} onPress={() => onSelect(key)} disabled={disabled} />
  )}</View>;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.xs },
  item: { flexGrow: 1, minWidth: t.size.touchTarget, minHeight: t.size.touchTarget, justifyContent: 'center', paddingHorizontal: t.spacing.sm,
    paddingVertical: t.spacing.sm, borderRadius: t.radii.control },
  selected: { backgroundColor: t.colors.primarySubtle },
  selectedText: { fontWeight: t.typography.pageTitle.fontWeight },
  pressed: { opacity: t.opacity.pressed },
});
