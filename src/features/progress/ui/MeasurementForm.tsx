import { useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Keyboard, StyleSheet, TextInput, View } from 'react-native';
import type { LocalDateKey } from '../../../shared/utils/localCalendar';
import { getLocalDateKey } from '../../../shared/utils/localCalendar';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Screen } from '../../../shared/ui/Screen';
import { tokens as t } from '../../../shared/theme/tokens';
import { useMeasurementCopy } from '../model/copy';
import { displayDay, displayValue, parseDay, parseReading, type Metric, type Reading } from '../model/measurements';
import { Choice, MetricSelector } from './MeasurementControls';

type Props = {
  initial: Metric; editing?: Reading; today: LocalDateKey; rows: readonly Reading[];
  change: (row: Reading, expected: number | null, remove?: boolean) => Promise<'saved' | 'conflict'>;
  close: () => void;
};

export function MeasurementForm({ initial, editing, rows, today, change, close }: Props) {
  const { copy, locale, unit } = useMeasurementCopy();
  const [metric, setMetric] = useState(initial);
  const [date, setDate] = useState(displayDay(editing?.day ?? today));
  const [drafts, setDrafts] = useState<Partial<Record<Metric, string>>>(() =>
    editing ? { [initial]: displayValue(initial, editing.value, locale) } : {});
  const [failure, setFailure] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);
  const lock = useRef(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const dateInput = useRef<ComponentRef<typeof TextInput>>(null);
  const day = parseDay(date, today);
  const text = drafts[metric] ?? '';
  const value = parseReading(metric, text);
  const invalid = metric === 'weight' ? copy.invalidWeight : copy.invalidSize;
  // Keep the original value while editing, even if a foreground refresh loads a newer version.
  const original = useRef(editing).current;
  const previous = original ?? rows.find(r => r.day === day && r.metric === metric);
  const yesterday = new Date(today + 'T00:00:00Z');
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const prior = yesterday.toISOString().slice(0, 10) as LocalDateKey;
  function warn(message: string) {
    setFailure(message);
    AccessibilityInfo.announceForAccessibility(message);
  }
  async function save(remove = false) {
    if (lock.current) return;
    if (!day || day > getLocalDateKey(new Date())) { dateInput.current?.focus(); return warn(copy.invalidDate); }
    if (!remove && value === null) { input.current?.focus(); return warn(invalid); }
    lock.current = true;
    setSaving(true);
    Keyboard.dismiss();
    try {
      const row = remove ? editing! : { metric, day, value: value! };
      const result = await change(row, previous?.value ?? null, remove);
      if (result === 'saved') close();
      else warn(copy.conflict);
    } catch { warn(copy.writeError); }
    finally { lock.current = false; setSaving(false); }
  }
  const error = failure ? <AppText accessibilityRole="alert" accessibilityLiveRegion="polite" tone="destructive">{failure}</AppText> : null;
  return (
    <Screen edges={['left', 'right', 'bottom']} scroll keyboardAware testID="measurement-form" contentContainerStyle={styles.page}>
      {editing ? <AppText variant="pageTitle">{copy[metric]}</AppText>
        : <MetricSelector metric={metric} disabled={saving} onSelect={key => { setMetric(key); setFailure(''); }} />}
      <Card style={styles.group}>
        <View style={[styles.row, { minHeight: t.size.button }]}>
          <AppText variant="label" maxFontSizeMultiplier={t.accessibility.controlTextScale}>{copy[metric]}, {unit(metric)}</AppText>
          {focused && <Button maxFontSizeMultiplier={t.accessibility.controlTextScale} variant="ghost" label={copy.done} onPress={Keyboard.dismiss} />}
        </View>
        <TextInput testID="measurement-value" value={text} ref={input} editable={!saving && !confirm} maxLength={20}
          accessibilityLabel={[copy[metric], unit(metric), failure === invalid && failure].filter(Boolean).join(', ')}
          maxFontSizeMultiplier={t.accessibility.controlTextScale} keyboardType="decimal-pad" returnKeyType="done" inputAccessoryViewButtonLabel={copy.done}
          onSubmitEditing={Keyboard.dismiss} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          onChangeText={next => { setDrafts(current => ({ ...current, [metric]: next })); setFailure(''); }}
          style={[styles.input, t.typography.sectionTitle, failure === invalid && styles.invalid]} />
        {failure === invalid && error}
        <AppText variant="label">{copy.date}</AppText>
        {editing ? <AppText>{date}</AppText> : <>
          <TextInput testID="measurement-date" ref={dateInput} maxFontSizeMultiplier={t.accessibility.controlTextScale} value={date} editable={!saving}
            accessibilityLabel={copy.date + ', ' + (failure === copy.invalidDate ? failure : copy.dateHelp)} placeholder={copy.dateHelp}
            onChangeText={v => { setDate(v); setFailure(''); }} selectTextOnFocus maxLength={10}
            returnKeyType="done" autoCorrect={false} style={[styles.input, failure === copy.invalidDate && styles.invalid]} />
          {failure === copy.invalidDate && error}
          <View style={styles.row}>
            {([today, prior] as const).map(d => <Choice key={d} label={d === today ? copy.today : copy.yesterday}
              selected={day === d} disabled={saving} onPress={() => { Keyboard.dismiss(); setDate(displayDay(d)); setFailure(''); }} />)}
          </View>
          {previous && <AppText tone="textSecondary" accessibilityLiveRegion="polite">
            {copy.replace} {displayValue(metric, previous.value, locale)} {unit(metric)}
          </AppText>}
        </>}
      </Card>
      {failure !== invalid && (editing || failure !== copy.invalidDate) && error}
      {confirm && editing ? <>
        <AppText>{copy.remove} · {displayDay(editing.day)} · {displayValue(metric, editing.value, locale)} {unit(metric)}?</AppText>
        <Button label={copy.confirm} variant="destructive" loading={saving} onPress={() => void save(true)} />
        <Button label={copy.cancel} variant="secondary" disabled={saving} onPress={() => setConfirm(false)} />
      </> : <>
        <Button testID="measurement-save" label={previous && !editing ? copy.replaceButton : copy.save}
          loading={saving} onPress={() => void save()} />
        {editing && <Button variant="ghost" label={copy.remove} disabled={saving}
          onPress={() => { Keyboard.dismiss(); setFailure(''); setConfirm(true); }} />}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: t.spacing.lg }, group: { gap: t.spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm },
  input: { ...t.typography.body, minHeight: t.size.button, backgroundColor: t.colors.surfaceSecondary, color: t.colors.text,
    borderRadius: t.radii.control, padding: t.spacing.md, borderWidth: 1, borderColor: t.colors.surfaceSecondary },
  invalid: { borderColor: t.colors.destructive },
});
