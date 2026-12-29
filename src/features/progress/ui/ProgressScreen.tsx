import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { mascotAssets } from '../../../shared/assets/mascot';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { Screen } from '../../../shared/ui/Screen';
import type { LocalDateKey } from '../../../shared/utils/localCalendar';
import { chartPoints, displayDay, displayValue, series, type Metric, type Period, type Reading } from '../model/measurements';
import { useMeasurementCopy } from '../model/copy';
import { Choice, MetricSelector } from './MeasurementControls';

function Trend({ rows }: { rows: readonly Reading[] }) {
  const { copy, locale, unit } = useMeasurementCopy();
  const [width, setWidth] = useState(0);
  const height = 132;
  const points = chartPoints(rows).map(point => ({ ...point, x: point.x * Math.max(0, width - 10) + 5, y: point.y * height }));
  const first = rows[0], last = rows[rows.length - 1];
  const format = (n: number) => displayValue(first.metric, n, locale);
  const min = Math.min(...points.map(p => p.value));
  const max = Math.max(...points.map(p => p.value));
  const delta = last.value - first.value;
  const change = (delta > 0 ? '+' : '') + format(delta) + ' ' + unit(first.metric);
  return (
    <View style={styles.stack}>
      <View style={styles.row}>
        <AppText variant="bodySecondary" tone="textSecondary">{copy.change}</AppText>
        <AppText variant="cardTitle">{change}</AppText>
      </View>
      <View accessible accessibilityRole="image"
        accessibilityLabel={`${copy.chart}. ${copy[first.metric]}. ${displayDay(first.day)}, ${format(first.value)} ${unit(first.metric)}. ${displayDay(last.day)}, ${format(last.value)} ${unit(last.metric)}`}>
        <View style={styles.plot}>
          <View style={[styles.axis, min === max && styles.flat]}>
            <AppText variant="caption" tone="textSecondary">{format(max)}</AppText>
            {min !== max && <AppText variant="caption" tone="textSecondary">{format(min)}</AppText>}
          </View>
          <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height, flex: 1 }}>
            {[0.1, 0.5, 0.9].map(y => <View key={y} style={[styles.guide, { top: height * y }]} />)}
            {width > 0 && points.map((p, index) => {
              const prev = points[index - 1];
              if (!prev) return null;
              const dx = p.x - prev.x, dy = p.y - prev.y, length = Math.hypot(dx, dy);
              return <View key={p.day} style={[styles.line, {
                left: (p.x + prev.x - length) / 2, top: (p.y + prev.y) / 2 - 1.5, width: length,
                transform: [{ rotate: Math.atan2(dy, dx) + 'rad' }],
              }]} />;
            })}
            {width > 0 && points.map((p, index) => <View key={'dot-' + p.day} style={[
              styles.dot, { left: p.x - 5, top: p.y - 5 }, index === points.length - 1 && styles.latest,
            ]} />)}
          </View>
        </View>
        <View style={styles.row}>
          <AppText variant="caption" tone="textSecondary">{displayDay(first.day)}</AppText>
          <AppText variant="caption" tone="textSecondary">{displayDay(last.day)}</AppText>
        </View>
      </View>
    </View>
  );
}

type Props = {
  rows: readonly Reading[] | null; error: boolean; retry: () => void; today: LocalDateKey;
  onEntry: (metric: Metric, day?: LocalDateKey) => void;
};

export function ProgressScreen({ rows, error, retry, today, onEntry }: Props) {
  const { copy, locale, unit } = useMeasurementCopy();
  const [metric, setMetric] = useState<Metric>('weight');
  const [period, setPeriod] = useState<Period>('all');
  const [limit, setLimit] = useState(10);
  const selected = series(rows ?? [], metric, today, period);
  const latest = selected[selected.length - 1];
  const format = (n: number) => displayValue(metric, n, locale) + ' ' + unit(metric);
  const periods = [[30, copy.days30], [90, copy.days90], ['all', copy.all]] as const;
  return (
    <Screen edges={['left', 'right']} scroll testID="measurements-screen" contentContainerStyle={styles.page}>
      <MetricSelector metric={metric} onSelect={key => { setMetric(key); setLimit(10); }} />
      {error ? <Card style={styles.stack}><AppText tone="destructive">{copy.readError}</AppText>
        <Button label={copy.retry} onPress={retry} /></Card> : !rows ? <AppText>{copy.loading}</AppText> : <>
        <Card style={styles.stack}>
          <View style={styles.row}>
            <AppText variant="cardTitle">{copy[metric]}</AppText>
            {latest && <AppText variant="bodySecondary" tone="textSecondary">{displayDay(latest.day)}</AppText>}
          </View>
          {!latest && period === 'all' && <Image accessible={false} resizeMode="contain" source={mascotAssets.progress}
            style={{ width: '100%', height: 134 }} />}
          {latest ? <AppText variant="pageTitle">{format(latest.value)}</AppText>
            : <AppText variant="sectionTitle">{period === 'all' ? copy.first : copy.noPeriod}</AppText>}
          <View style={styles.row}>{periods.map(([id, name]) =>
            <Choice key={id} label={name} selected={period === id} onPress={() => { setPeriod(id); setLimit(10); }} />
          )}</View>
          {selected.length >= 2 ? <Trend rows={selected} /> : latest ? <AppText tone="textSecondary">{copy.single}</AppText>
            : period === 'all' && <AppText tone="textSecondary">{copy.hint}</AppText>}
          <Button label={copy.add} onPress={() => onEntry(metric)} testID="measurement-add" />
        </Card>
        {!!selected.length && <>
          <AppText variant="sectionTitle">{copy.history}</AppText>
          <Card padding="compact">
            {selected.slice(-limit).reverse().map(item =>
              <Pressable key={item.day} accessibilityRole="button" testID={`measurement-edit-${metric}-${item.day}`}
                accessibilityLabel={`${copy.edit}. ${copy[metric]}, ${displayDay(item.day)}, ${format(item.value)}`}
                style={({ pressed }) => [styles.history, pressed && styles.pressed]} onPress={() => onEntry(metric, item.day)}>
                <View style={[styles.row, styles.reading]}>
                  <AppText variant="bodySecondary" tone="textSecondary">{displayDay(item.day)}</AppText>
                  <AppText variant="cardTitle">{format(item.value)}</AppText>
                </View>
                <Icon name="edit" size="small" />
              </Pressable>)}
            {selected.length > limit && <Button variant="ghost" label={copy.more} onPress={() => setLimit(n => n + 10)} />}
          </Card>
        </>}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: t.spacing.lg, paddingTop: t.spacing.md },
  stack: { gap: t.spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.xs },
  plot: { flexDirection: 'row', gap: t.spacing.sm },
  axis: { justifyContent: 'space-between', paddingVertical: t.spacing.xs, maxWidth: '34%' },
  flat: { justifyContent: 'center' },
  guide: { position: 'absolute', width: '100%', height: 1, backgroundColor: t.colors.divider },
  line: { position: 'absolute', height: 3, borderRadius: 2, backgroundColor: t.colors.primary },
  dot: { position: 'absolute', height: 10, width: 10, borderRadius: 5, borderColor: t.colors.primaryText,
    backgroundColor: t.colors.surface, borderWidth: 2 },
  latest: { backgroundColor: t.colors.primary, transform: [{ scale: 1.4 }] },
  history: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, padding: t.spacing.md, minHeight: t.size.button },
  reading: { flex: 1, minWidth: 0 },
  pressed: { opacity: t.opacity.pressed },
});
