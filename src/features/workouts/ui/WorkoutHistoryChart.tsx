import { ScrollView, StyleSheet, View } from 'react-native';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { formatHistoryDate, historyNumber, historyChartNumber, type ChartMetric, type HistoryChartPoint } from '../model/historyPresentation';
import { h, useHistoryCopy } from './HistoryUI';

/** Native bars keep every observed value accessible; no interpolated or synthetic points. */
export function WorkoutHistoryChart({ points, metric }: { points: readonly HistoryChartPoint[]; metric: ChartMetric }) {
  const { copy, locale } = useHistoryCopy(), scale = metric === 'reps' ? 1 : 1000;
  const unit = metric === 'weight' ? copy.kg : metric === 'reps' ? copy.reps : metric === 'duration' ? copy.seconds : copy.meters;
  const max = points.reduce((n, p) => Math.max(n, p.value), 0), middle = Math.floor(max / 2);
  return <View style={h.section} testID="history-chart">
    <AppText variant="caption" tone="textSecondary">{unit}</AppText>
    {!points.length ? <AppText tone="textSecondary" testID="history-chart-empty">{copy.noChart}</AppText> : <>
      <View style={h.row}><View style={styles.axis} accessible={false}>{[max, middle, 0].map((n, i) => <AppText key={i} variant="caption" tone="textTertiary">{historyChartNumber(n, locale, scale)}</AppText>)}</View>
        <ScrollView style={styles.viewport} horizontal showsHorizontalScrollIndicator testID="history-chart-scroll" contentContainerStyle={styles.plot}>
          {points.map(p => <View key={p.sessionId} style={styles.column} accessible accessibilityLabel={`${formatHistoryDate(p.at, locale)}: ${historyNumber(p.value, locale, scale)} ${unit}`} testID={`history-chart-point-${p.sessionId}`}>
            <AppText variant="caption" tone="primaryText" align="center">{historyChartNumber(p.value, locale, scale)}</AppText>
            <View style={styles.track}><View style={[styles.bar, { height: max ? Math.max(2, p.value / max * 112) : 2 }]} /></View>
            <AppText variant="caption" tone="textSecondary" align="center">{formatHistoryDate(p.at, locale, true)}</AppText>
          </View>)}
        </ScrollView>
      </View><AppText variant="caption" tone="textTertiary" align="center">{copy.dateAxis}</AppText>
      {points.length === 1 && <AppText variant="bodySecondary" tone="textSecondary" testID="history-chart-single">{copy.singlePoint}</AppText>}
    </>}
    <AppText variant="caption" tone="textSecondary">{copy.chartHint}</AppText>
  </View>;
}
const styles = StyleSheet.create({
  viewport: { flex: 1, minWidth: 0 },
  axis: { width: 40, flexShrink: 0, height: 114, justifyContent: 'space-between' }, plot: { gap: 16, alignItems: 'flex-end', paddingBottom: 6, paddingRight: 12 },
  column: { width: 80, flexShrink: 0, gap: 4 }, track: { height: 114, justifyContent: 'flex-end', alignItems: 'center', borderBottomWidth: 1, borderColor: t.colors.divider },
  bar: { width: 28, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: t.colors.primary },
});
