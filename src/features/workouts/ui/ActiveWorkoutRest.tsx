import { Modal, StyleSheet, TextInput, View } from 'react-native';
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
import { formatWorkoutClock } from '../model/activeWorkoutPresentation';
export function ActiveWorkoutRest({ session, now, disabled, onSettings }: { session: WorkoutSession; now: string; disabled: boolean; onSettings: () => void }) {
  const timer = session.execution?.timer, view = timer ? restTimerView(timer, now) : null, running = view?.ok && view.value.status === 'running', paused = view?.ok && view.value.status === 'paused';
  const fraction = timer && view?.ok && timer.duration > 0 ? Math.min(1, Math.max(0, view.value.remaining / timer.duration)) : 0;
  return <Card padding="compact" style={styles.card}><View style={styles.timer} testID="active-rest-timer">
    <View style={styles.row}><View style={styles.flex}><AppText variant="caption" tone="textSecondary">{paused ? 'Отдых на паузе' : running ? 'Отдых' : 'Между подходами'}</AppText><AppText variant={running || paused ? 'cardTitle' : 'bodySecondary'} style={styles.clock} testID="active-rest-remaining">{view?.ok && (running || paused) ? formatWorkoutClock(Math.ceil(view.value.remaining / 1000) * 1000) : `Отдых ${formatWorkoutClock(session.execution?.restDuration ?? 90000)}`}</AppText></View>
      {(running || paused) && <IconButton icon={paused ? 'play' : 'pause'} label={paused ? 'Продолжить таймер' : 'Пауза таймера'} disabled={disabled} variant="ghost" onPress={() => void activeWorkoutUI.rest(paused ? 'resumeRest' : 'pauseRest')} testID="active-rest-pause" />}
      {(running || paused) && <IconButton icon="skip" label="Пропустить отдых" disabled={disabled} variant="ghost" onPress={() => void activeWorkoutUI.rest('skipRest')} testID="active-rest-skip" />}
      <IconButton icon="settings" label="Настроить время отдыха" disabled={disabled} variant="ghost" onPress={onSettings} testID="active-rest-settings" />
    </View>
    {(running || paused) && timer && view?.ok && <View accessible accessibilityRole="progressbar" accessibilityLabel="Оставшееся время отдыха" accessibilityValue={{ min: 0, max: Math.ceil(timer.duration / 1000), now: Math.ceil(view.value.remaining / 1000) }} testID="active-rest-progress" style={styles.track}><View testID="active-rest-progress-fill" style={[styles.fill, paused && styles.paused, { width: `${fraction * 100}%` }]} /></View>}
    {view && !view.ok && <AppText variant="caption" tone="destructive">Проверьте время устройства.</AppText>}
  </View></Card>;
}
export function ActiveWorkoutRestSettings({ value, error, busy, onChange, onSave, onClose }: { value: string; error: string | null; busy: boolean; onChange: (value: string) => void; onSave: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { if (!busy) onClose(); }}>
    <Screen scroll keyboardAware edges={['left', 'right', 'bottom']} contentContainerStyle={[styles.settings, { paddingTop: insets.top + t.spacing.xl }]} testID="active-rest-settings-sheet">
      <View style={styles.row}><AppText variant="sectionTitle" style={styles.flex}>Время отдыха</AppText><IconButton icon="close" label="Закрыть настройки" variant="ghost" disabled={busy} onPress={onClose} testID="active-rest-settings-close" /></View>
      <AppText tone="textSecondary">Для следующих записанных подходов. Текущий таймер продолжит отсчёт.</AppText>
      <AppText variant="label">Секунды</AppText><TextInput value={value} editable={!busy} onChangeText={onChange} keyboardType="decimal-pad" maxLength={12} accessibilityLabel="Отдых, секунды" style={styles.input} testID="active-rest-duration-input" />
      <View style={styles.presets}>{[30, 60, 90, 120].map(seconds => <View key={seconds} style={styles.preset}><Button label={`${seconds} с`} variant="secondary" disabled={busy} onPress={() => onChange(String(seconds))} testID={`active-rest-preset-${seconds}`} /></View>)}</View>
      {!!error && <AppText tone="destructive" accessibilityLiveRegion="polite">{error}</AppText>}
      <Button label="Сохранить" loading={busy} onPress={onSave} testID="active-rest-settings-save" />
    </Screen>
  </Modal>;
}
const styles = StyleSheet.create({ card: { padding: t.spacing.sm }, timer: { gap: t.spacing.xs }, row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 }, clock: { fontVariant: ['tabular-nums'] }, track: { height: 3, borderRadius: 2, backgroundColor: t.colors.surfaceSecondary, overflow: 'hidden' }, fill: { height: 3, borderRadius: 2, backgroundColor: t.colors.primary, opacity: 0.65 }, paused: { backgroundColor: t.colors.textTertiary, opacity: 0.5 }, settings: { gap: t.spacing.lg }, presets: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, preset: { flexBasis: '45%', flexGrow: 1 }, input: { ...t.typography.body, color: t.colors.text, backgroundColor: t.colors.surface, minHeight: t.size.button, borderRadius: t.radii.control, padding: t.spacing.lg } });
