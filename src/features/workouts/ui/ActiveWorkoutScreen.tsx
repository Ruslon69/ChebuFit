import { workoutText } from '../model/workoutText';
import { currentLocale } from '../../../shared/i18n/locale';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { activeWorkoutUI } from '../../../application/workouts/workouts';
import { useWorkoutClock } from '../../../application/workouts/ActiveWorkoutRuntime';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { ExerciseArtwork } from './ExerciseArtwork';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { IconButton } from '../../../shared/ui/IconButton';
import { Screen } from '../../../shared/ui/Screen';
import { hasSetChanges } from '../application/activeWorkoutDraft';
import type { WorkoutSession } from '../domain/workout';
import { durationToSeconds } from '../domain/workout';
import { elapsedWorkoutTime, formatWorkoutClock, spokenWorkoutDuration, workoutProgress } from '../model/activeWorkoutPresentation';
import { exerciseCount } from '../model/workoutBuilder';
import { WorkoutConfirmation } from './WorkoutFeedback';
import { ActiveWorkoutFailure } from './ActiveWorkoutFailure';
import { ActiveWorkoutSet, WorkoutTextAction } from './ActiveWorkoutSet';
import { ActiveWorkoutRest, ActiveWorkoutRestSettings } from './ActiveWorkoutRest';
type Confirmation = { type: 'finish'; session: WorkoutSession; pending: number } | { type: 'cancel'; token: string } | { type: 'reload' } | { type: 'leave'; repeat: () => void };
export function ActiveWorkoutScreen({ completionFeedback }: { completionFeedback?: ReactNode } = {}) {
  const state = useSyncExternalStore(activeWorkoutUI.subscribe, activeWorkoutUI.getSnapshot), now = useWorkoutClock(), router = useRouter(), insets = useSafeAreaInsets(), headerHeight = useHeaderHeight();
  const [keyboard, setKeyboard] = useState(false), [allowLeave, setAllowLeave] = useState(false), [confirmation, setConfirmation] = useState<Confirmation | null>(null), [settings, setSettings] = useState(false), [restInput, setRestInput] = useState('90'), [restError, setRestError] = useState<string | null>(null);
  const session = state.active.session, inProgress = session?.status === 'inProgress', busy = state.actionBusy || state.active.busy, locked = busy || state.active.blocked || !!state.active.pendingAction, dirty = activeWorkoutUI.hasUnsavedInputs(), progress = session ? workoutProgress(session) : null;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const focusedSetInput = useRef<ReturnType<typeof TextInput.State.currentlyFocusedInput>>(undefined);
  const revealFocusedInput = useCallback(() => {
    if (Platform.OS === 'web') return;
    const input = TextInput.State.currentlyFocusedInput();
    if (input && input === focusedSetInput.current && Keyboard.isVisible()) scrollRef.current?.scrollResponderScrollNativeHandleToKeyboard(input, headerHeight + insets.bottom + t.spacing.md, true);
  }, [headerHeight, insets.bottom]);
  const focusSetInput = useCallback(() => {
    if (Platform.OS === 'web') return;
    focusedSetInput.current = TextInput.State.currentlyFocusedInput();
    revealFocusedInput();
  }, [revealFocusedInput]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setKeyboard(true);
      revealFocusedInput();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, [revealFocusedInput]);
  const disablePrevention = usePreventRemove(!allowLeave && !!inProgress && (busy || dirty), ({ repeat }) => { if (!busy) { Keyboard.dismiss(); setConfirmation({ type: 'leave', repeat }); } });
  const back = () => router.canGoBack() ? router.back() : router.replace('/workouts');
  const openSettings = () => { const seconds = session?.execution ? durationToSeconds(session.execution.restDuration) : null; setRestInput(seconds?.ok ? seconds.value.replace('.', ',') : '90'); setRestError(null); Keyboard.dismiss(); setSettings(true); };
  const closeConfirmation = () => { if (confirmation?.type === 'cancel') activeWorkoutUI.dismissCancel(); setConfirmation(null); };
  const finish = () => { Keyboard.dismiss(); const reviewed = activeWorkoutUI.requestFinish(); if (reviewed.ok) setConfirmation({ type: 'finish', ...reviewed.value }); };
  const cancel = () => { Keyboard.dismiss(); const reviewed = activeWorkoutUI.requestCancel(); if (reviewed.ok) setConfirmation({ type: 'cancel', token: reviewed.value.id }); };
  const confirm = async () => { if (!confirmation || busy) return;
    if (confirmation.type === 'leave') { setAllowLeave(true); disablePrevention(); confirmation.repeat(); }
    else if (confirmation.type === 'finish') await activeWorkoutUI.finish(confirmation.session);
    else if (confirmation.type === 'cancel') await activeWorkoutUI.cancel(confirmation.token);
    else await activeWorkoutUI.reloadConfirmed();
    setConfirmation(null);
  };
  const title = session?.name ?? state.fallbackName ?? workoutText("Тренировка");
  const draftHint = state.draftStatus === 'failed'
    ? dirty ? workoutText("Не удалось сохранить черновик. Запишите подход перед выходом.") : workoutText("Не удалось обновить черновик. Проверьте значения подходов.")
    : workoutText("Запишите подход или сбросьте ввод, чтобы завершить тренировку.");
  const finishDisabled = locked || !progress?.completed || dirty;
  const elapsed = session ? elapsedWorkoutTime(session, now) : 0;
  const progressText = workoutText("$1 из $2 подходов записано$3", progress?.completed ?? 0, progress?.total ?? 0, progress?.skipped ? workoutText(" · $1 пропущено", progress.skipped) : '');
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={headerHeight} testID="active-workout-root">
    <Stack.Screen options={{ headerLeft: () => <IconButton icon="chevronLeft" variant="ghost" label={workoutText("Назад к тренировкам")} disabled={busy} onPress={back} testID="active-back" />, headerRight: () => keyboard ? <WorkoutTextAction label={workoutText("Готово")} onPress={() => Keyboard.dismiss()} testID="active-keyboard-done" /> : inProgress ? <Pressable accessibilityRole="button" accessibilityLabel={workoutText("Завершить тренировку")} accessibilityHint={dirty ? workoutText("Сначала запишите или сбросьте введённые значения.") : !progress?.completed ? workoutText("Сначала запишите хотя бы один подход.") : workoutText("Открывает подтверждение завершения.")} accessibilityState={{ disabled: finishDisabled, busy }} disabled={finishDisabled} onPress={finish} testID="active-finish" style={({ pressed }) => [styles.finishAction, finishDisabled && styles.finishDisabled, pressed && { opacity: t.opacity.pressed }]}><AppText variant="label" tone={finishDisabled ? 'disabledText' : 'primaryText'} maxFontSizeMultiplier={t.accessibility.controlTextScale} accessible={false}>{workoutText("Завершить")}</AppText></Pressable> : null }} />
    <Screen scroll scrollRef={scrollRef} keyboardAware automaticallyAdjustKeyboardInsets={false} edges={['left', 'right', 'bottom']} contentContainerStyle={styles.content} testID="active-workout-screen">
      <ActiveWorkoutFailure state={state} onRetry={() => void (state.active.pendingAction ? activeWorkoutUI.retryPending() : activeWorkoutUI.recover(true))} onReload={() => setConfirmation({ type: 'reload' })} />
      {state.phase === 'loading' ? <ActivityIndicator color={t.colors.primaryText} accessibilityLabel={workoutText("Восстановление тренировки")} /> : !session ? <Card><View style={styles.section}><AppText variant="sectionTitle">{workoutText("Нет активной тренировки")}</AppText><AppText tone="textSecondary">{workoutText("Выберите сохранённую программу, чтобы начать.")}</AppText><Button label={workoutText("К тренировкам")} onPress={back} /></View></Card> : !inProgress ? <>
        <Card><View style={styles.summary} testID="active-completion-summary">
          <View style={styles.summaryHeading}><View style={[styles.success, session.status === 'cancelled' && styles.cancelled]}><Icon name={session.status === 'completed' ? 'check' : 'close'} color={session.status === 'completed' ? t.colors.success : t.colors.textSecondary} /></View><View style={styles.flex}><AppText variant="sectionTitle">{session.status === 'completed' ? workoutText("Тренировка завершена") : workoutText("Тренировка отменена")}</AppText><AppText variant="bodySecondary" tone="textSecondary">{title}</AppText></View></View>
          <View style={styles.duration}><AppText variant="caption" tone="textSecondary">{workoutText("Длительность тренировки")}</AppText><AppText variant="display" accessibilityLabel={spokenWorkoutDuration(elapsed)} testID="active-summary-duration">{formatWorkoutClock(elapsed)}</AppText></View>
          <View style={styles.summaryStats}>
            <View style={styles.summaryStat}><AppText variant="sectionTitle" testID="active-summary-exercises">{progress?.completedExercises} / {session.exercises.length}</AppText><AppText variant="bodySecondary" tone="textSecondary">{workoutText("Упражнений выполнено")}</AppText></View>
            <View style={styles.summaryStat}><AppText variant="sectionTitle" testID="active-summary-sets">{progress?.completed}</AppText><AppText variant="bodySecondary" tone="textSecondary">{workoutText("Подходов записано")}</AppText></View>
          </View>
          <View style={styles.duration}><AppText variant="bodySecondary" tone="textSecondary">{session.status === 'completed' ? workoutText("Результаты сохранены. Хорошая работа!") : workoutText("Записанные результаты остались в истории.")}</AppText>{!!progress?.skipped && <AppText variant="caption" tone="textSecondary">{workoutText("Пропущено подходов:")} {progress.skipped}</AppText>}</View>
          <Button label={workoutText("К тренировкам")} onPress={back} testID="active-summary-back" />
        </View></Card>
        {session.status === 'completed' && completionFeedback}
      </> : <>
        <View style={styles.workoutHeader} testID="active-workout-header"><AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale} testID="active-workout-name">{title}</AppText><View style={styles.stat}><AppText variant="label" accessibilityLabel={workoutText("Прошло $1", spokenWorkoutDuration(elapsed))} style={styles.elapsed} testID="active-elapsed">{formatWorkoutClock(elapsed)}</AppText><AppText variant="bodySecondary" tone="textSecondary">{exerciseCount(session.exercises.length)}</AppText></View>
          <View accessible accessibilityRole="progressbar" accessibilityLabel={workoutText("Прогресс тренировки")} aria-valuemin={0} aria-valuemax={Math.max(1, progress?.total ?? 0)} aria-valuenow={(progress?.completed ?? 0) + (progress?.skipped ?? 0)} aria-valuetext={progressText.replace(' · ', '. ')} style={styles.workoutHeader}>
            <AppText variant="caption" tone="textSecondary" testID="active-progress">{progressText}</AppText>
            <View style={styles.track}><View style={[styles.fill, { width: `${progress?.total ? ((progress.completed + progress.skipped) / progress.total) * 100 : 0}%` }]} /></View>
          </View>
          {(dirty || state.draftStatus === 'failed') && <AppText variant="caption" tone={state.draftStatus === 'failed' ? 'destructive' : 'textSecondary'} accessibilityLiveRegion="polite" testID="active-unsaved-input">{draftHint}</AppText>}
        </View>
        <ActiveWorkoutRest session={session} now={now} disabled={locked} onSettings={openSettings} />
        <View style={styles.section}>{session.exercises.map((entry, index) => {
          const exercise = exerciseCatalog.getById(entry.exerciseId), execution = session.execution?.exercises.find(row => row.exerciseInstanceId === entry.id), expanded = state.selectedExerciseId === entry.id;
          const exerciseName = exercise?.content[currentLocale()]?.name ?? workoutText("Упражнение");
          const recorded = execution?.sets.filter(set => set.status === 'completed').length ?? 0;
          const total = execution?.sets.length ?? 0;
          const changed = execution?.sets.some(slot => state.forms[slot.id] && hasSetChanges(state.forms[slot.id]));
          return <Card key={entry.id} padding="compact" style={styles.exerciseCard} testID={`active-exercise-${entry.id}`}><View style={styles.section}>
            <Pressable accessibilityRole="button" accessibilityLabel={workoutText("$1. Упражнение $2 из $3. Подходов записано: $4 из $5.$6", exerciseName, index + 1, session.exercises.length, recorded, total, changed ? workoutText(" Есть черновик.") : '')} accessibilityState={{ expanded }} onPress={() => activeWorkoutUI.selectExercise(expanded ? '' : entry.id)} testID={`active-exercise-header-${entry.id}`} style={styles.exerciseHeader}>
              <ExerciseArtwork media={exercise?.media} context="thumbnail" /><View style={styles.flex}><AppText variant="cardTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{exerciseName}</AppText><AppText variant="caption" tone={expanded ? 'primaryText' : 'textSecondary'}>{index + 1} / {session.exercises.length} · {recorded} / {total} {workoutText("подходов")}{changed ? workoutText(" · Черновик") : ''}</AppText></View><Icon name={expanded ? 'chevronDown' : 'chevron'} size="small" />
            </Pressable>
            {expanded && <>{!!entry.notes && <AppText variant="bodySecondary" tone="textSecondary">{entry.notes}</AppText>}{execution?.sets.map(slot => state.forms[slot.id] && <ActiveWorkoutSet key={slot.id} entry={entry} exerciseName={exerciseName} slot={slot} form={state.forms[slot.id]} disabled={locked} onInputFocus={focusSetInput} />)}<Button label={workoutText("Добавить подход")} accessibilityLabel={workoutText("Добавить подход. $1", exerciseName)} variant="ghost" disabled={locked} onPress={() => void activeWorkoutUI.addExtra(entry.id)} testID={`active-add-extra-${entry.id}`} /></>}
          </View></Card>;
        })}</View>
        <WorkoutTextAction label={workoutText("Отменить тренировку")} disabled={locked} onPress={cancel} testID="active-cancel" />
      </>}
    </Screen>
    {settings && <ActiveWorkoutRestSettings value={restInput} error={restError} busy={busy || state.active.blocked} onChange={value => { setRestInput(value); setRestError(null); }} onClose={() => setSettings(false)} onSave={() => { void activeWorkoutUI.configureRest(restInput).then(result => { if (result.ok) { Keyboard.dismiss(); setSettings(false); } else if (result.error === 'invalidValue') setRestError(workoutText("Введите от 0 до 86 400 секунд, до 3 знаков после запятой.")); else { Keyboard.dismiss(); setSettings(false); } }); }} />}
    {confirmation && <WorkoutConfirmation title={confirmation.type === 'finish' ? workoutText("Завершить тренировку?") : confirmation.type === 'cancel' ? workoutText("Отменить тренировку?") : confirmation.type === 'leave' ? workoutText("Вернуться к тренировкам?") : workoutText("Обновить данные?")} message={confirmation.type === 'finish' ? confirmation.pending ? workoutText("Оставшиеся подходы ($1) будут отмечены пропущенными. Записанные результаты сохранятся.", confirmation.pending) : workoutText("Все записанные результаты будут сохранены в истории.") : confirmation.type === 'cancel' ? workoutText("Сессия будет отменена. Записанные результаты останутся в истории, незаписанный ввод будет удалён.") : confirmation.type === 'leave' ? workoutText("Тренировка продолжится. Вернитесь к ней, чтобы проверить ввод и записать подход.") : workoutText("Неподтверждённое действие и незаписанный ввод будут отброшены. Сохранённые результаты загрузятся заново.")} action={confirmation.type === 'finish' ? workoutText("Завершить") : confirmation.type === 'cancel' ? workoutText("Отменить тренировку") : confirmation.type === 'leave' ? workoutText("Вернуться") : workoutText("Обновить")} actionVariant={confirmation.type === 'finish' || confirmation.type === 'leave' ? 'primary' : 'destructive'} busy={busy} onCancel={closeConfirmation} onConfirm={() => void confirm()} />}
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: t.colors.background },
  content: { gap: t.spacing.lg, paddingTop: t.spacing.sm, paddingBottom: t.spacing.lg },
  workoutHeader: { gap: t.spacing.xs }, elapsed: { ...t.typography.body, fontWeight: '600', fontVariant: ['tabular-nums'] },
  section: { gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 },
  stat: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm },
  finishAction: { minWidth: t.size.touchTarget, minHeight: t.size.touchTarget, paddingHorizontal: t.spacing.md, justifyContent: 'center', borderRadius: t.radii.pill, backgroundColor: t.colors.primarySubtle },
  finishDisabled: { backgroundColor: t.colors.disabledSurface },
  exerciseCard: { padding: t.spacing.sm }, exerciseHeader: { minHeight: t.size.touchTarget, flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm },
  track: { height: 3, borderRadius: 2, backgroundColor: t.colors.surfaceSecondary, overflow: 'hidden' }, fill: { height: 3, borderRadius: 2, backgroundColor: t.colors.primary },
  summary: { gap: t.spacing.xl }, summaryHeading: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }, duration: { gap: t.spacing.xs },
  summaryStats: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, summaryStat: { flexBasis: '44%', flexGrow: 1, padding: t.spacing.sm, gap: t.spacing.xs, borderRadius: t.radii.control, backgroundColor: t.colors.surfaceSecondary },
  success: { width: 40, height: 40, backgroundColor: t.colors.successSubtle, alignItems: 'center', justifyContent: 'center', borderRadius: 20 }, cancelled: { backgroundColor: t.colors.surfaceSecondary },
});
