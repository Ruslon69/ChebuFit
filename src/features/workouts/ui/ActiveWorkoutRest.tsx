import { workoutText } from '../model/workoutText';
import { Keyboard, Modal, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activeWorkoutUI } from '../../../application/workouts/workouts';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { IconButton } from '../../../shared/ui/IconButton';
import { Screen } from '../../../shared/ui/Screen';
import { restTimerView } from '../domain/restTimer';
import type { WorkoutSession } from '../domain/workout';
import { formatWorkoutClock, spokenWorkoutDuration } from '../model/activeWorkoutPresentation';
export function ActiveWorkoutRest({ session, now, disabled, onSettings }: { session: WorkoutSession; now: string; disabled: boolean; onSettings: () => void }) {
  const timer = session.execution?.timer, view = timer ? restTimerView(timer, now) : null, running = view?.ok && view.value.status === 'running', paused = view?.ok && view.value.status === 'paused';
  const fraction = timer && view?.ok && timer.duration > 0 ? Math.min(1, Math.max(0, view.value.remaining / timer.duration)) : 0;
  const showTimer = view?.ok && (running || paused);
  const { width, fontScale } = useWindowDimensions();
  const stackControls = showTimer && (width < 365 || fontScale > 1.3);
  const duration = session.execution?.restDuration ?? 90000;
  const remaining = showTimer ? Math.ceil(view.value.remaining / 1000) * 1000 : 0;
  return <Card padding="compact" style={styles.card}><View style={styles.timer} testID="active-rest-timer">
    <View style={[styles.row, stackControls && styles.stacked]}>
      <View style={stackControls ? styles.stackedClock : styles.flex} aria-hidden={showTimer}><AppText variant="caption" tone="textSecondary">{paused ? workoutText("Отдых на паузе") : running ? workoutText("Отдых") : workoutText("Между подходами")}</AppText><AppText variant={showTimer ? 'sectionTitle' : 'bodySecondary'} tone={running ? 'primaryText' : 'text'} accessibilityLabel={showTimer ? undefined : workoutText("Отдых $1", spokenWorkoutDuration(duration))} style={styles.clock} testID="active-rest-remaining">{showTimer ? formatWorkoutClock(remaining) : workoutText("Отдых $1", formatWorkoutClock(duration))}</AppText></View>
      <View style={styles.row}>
        {(running || paused) && <IconButton icon={paused ? 'play' : 'pause'} label={paused ? workoutText("Продолжить отдых") : workoutText("Поставить отдых на паузу")} disabled={disabled} variant="ghost" onPress={() => void activeWorkoutUI.rest(paused ? 'resumeRest' : 'pauseRest')} testID="active-rest-pause" />}
        {(running || paused) && <IconButton icon="skip" label={workoutText("Пропустить отдых")} disabled={disabled} variant="ghost" onPress={() => void activeWorkoutUI.rest('skipRest')} testID="active-rest-skip" />}
        <IconButton icon="settings" label={workoutText("Настроить время отдыха")} disabled={disabled} variant="ghost" onPress={onSettings} testID="active-rest-settings" />
      </View>
    </View>
    {showTimer && timer && <View accessible accessibilityRole="progressbar" accessibilityLabel={paused ? workoutText("Отдых на паузе. Осталось") : workoutText("Время отдыха. Осталось")} aria-valuemin={0} aria-valuemax={Math.ceil(timer.duration / 1000)} aria-valuenow={remaining / 1000} aria-valuetext={spokenWorkoutDuration(remaining)} testID="active-rest-progress" style={styles.track}><View testID="active-rest-progress-fill" style={[styles.fill, paused && styles.paused, { width: `${fraction * 100}%` }]} /></View>}
    {view && !view.ok && <AppText variant="caption" tone="destructive">{workoutText("Проверьте время устройства.")}</AppText>}
  </View></Card>;
}
export function ActiveWorkoutRestSettings({ value, error, busy, onChange, onSave, onClose }: { value: string; error: string | null; busy: boolean; onChange: (value: string) => void; onSave: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!busy) onClose(); }}>
    <Screen scroll keyboardAware edges={['left', 'right', 'bottom']} contentContainerStyle={[styles.settings, { paddingTop: insets.top + t.spacing.xl }]} testID="active-rest-settings-sheet">
      <View style={styles.row}><AppText variant="sectionTitle" style={styles.flex}>{workoutText("Время отдыха")}</AppText><IconButton icon="close" label={workoutText("Закрыть настройки")} variant="ghost" disabled={busy} onPress={onClose} testID="active-rest-settings-close" /></View>
      <AppText tone="textSecondary">{workoutText("Для следующих записанных подходов. Текущий таймер продолжит отсчёт.")}</AppText>
      <AppText variant="label">{workoutText("Секунды")}</AppText><TextInput value={value} editable={!busy} onChangeText={onChange} keyboardType="decimal-pad" returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} inputAccessoryViewButtonLabel={workoutText("Готово")} maxLength={12} accessibilityLabel={error ? workoutText("Отдых, секунды. $1", error) : workoutText("Отдых, секунды")} style={styles.input} testID="active-rest-duration-input" />
      <View style={styles.presets}>{[30, 60, 90, 120].map(seconds => <View key={seconds} style={styles.preset}><Button label={workoutText("$1 с", seconds)} accessibilityLabel={workoutText("$1 секунд отдыха", seconds)} variant="secondary" disabled={busy} onPress={() => onChange(String(seconds))} testID={`active-rest-preset-${seconds}`} /></View>)}</View>
      {!!error && <AppText tone="destructive" accessibilityLiveRegion="polite">{error}</AppText>}
      <Button label={workoutText("Сохранить")} loading={busy} onPress={onSave} testID="active-rest-settings-save" />
    </Screen>
  </Modal>;
}
const styles = StyleSheet.create({ card: { paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md }, timer: { gap: t.spacing.sm },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  stackedClock: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm, alignItems: 'center', justifyContent: 'space-between' }, row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 }, clock: { fontVariant: ['tabular-nums'] }, track: { height: t.size.progress, borderRadius: t.radii.pill, backgroundColor: t.colors.surfaceSecondary, overflow: 'hidden' }, fill: { height: t.size.progress, borderRadius: t.radii.pill, backgroundColor: t.colors.primaryText }, paused: { backgroundColor: t.colors.textTertiary }, settings: { gap: t.spacing.lg }, presets: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, preset: { flexBasis: '45%', flexGrow: 1 }, input: { ...t.typography.body, color: t.colors.text, backgroundColor: t.colors.surface, minHeight: t.size.button, borderRadius: t.radii.control, padding: t.spacing.lg } });
