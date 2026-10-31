import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { activeWorkoutUI, workoutService } from '../../../application/workouts/workouts';
import { useWorkoutClock } from '../../../application/workouts/ActiveWorkoutRuntime';
import { mascotAssets } from '../../../shared/assets/mascot';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { IconButton } from '../../../shared/ui/IconButton';
import { Screen } from '../../../shared/ui/Screen';
import { createWorkoutTemplateListController } from '../application/WorkoutTemplateListController';
import type { WorkoutTemplate } from '../domain/workout';
import { exerciseCount, formatTemplateDate } from '../model/workoutBuilder';
import { WorkoutConfirmation, WorkoutError } from './WorkoutFeedback';
import { ActiveWorkoutFailure } from './ActiveWorkoutFailure';
import { elapsedWorkoutTime, formatWorkoutClock } from '../model/activeWorkoutPresentation';
export function WorkoutsScreen() {
  const router = useRouter(), controller = useMemo(() => createWorkoutTemplateListController(workoutService), []);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [deleting, setDeleting] = useState<WorkoutTemplate | null>(null);
  const active = useSyncExternalStore(activeWorkoutUI.subscribe, activeWorkoutUI.getSnapshot), now = useWorkoutClock();
  const [resumeOffer, setResumeOffer] = useState(false), [reload, setReload] = useState(false);
  const activeSession = active.active.session?.status === 'inProgress' ? active.active.session : null;
  const activeBusy = active.actionBusy || active.active.busy;
  const startDisabled = active.phase !== 'ready' || activeBusy || active.active.blocked || !!active.active.pendingAction;
  const openActive = () => router.push('/active-workout');
  const start = async (id: string) => { const result = await activeWorkoutUI.startTemplate(id); if (result.ok) { if (result.value.started) openActive(); else setResumeOffer(true); } };
  useFocusEffect(useCallback(() => { void controller.load(); }, [controller]));
  useEffect(() => workoutService.subscribe(() => { void controller.load(); }), [controller]);
  const create = () => router.push('/workout-builder');
  return <>
    <Screen scroll edges={['left', 'right']} contentContainerStyle={styles.content} testID="workouts-screen">
      <View style={styles.section}>
        <AppText variant="pageTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>Мои тренировки</AppText>
        <AppText tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>Ваши упражнения и цели — в удобном порядке.</AppText>
      </View>
      <ActiveWorkoutFailure state={active} onRetry={() => { void (active.active.pendingAction ? activeWorkoutUI.retryPending().then(result => { if (result.ok && result.value.status === 'inProgress') openActive(); }) : activeWorkoutUI.recover(true)); }} onReload={() => setReload(true)} />
      {activeSession && <Card><View style={styles.section} testID="workouts-active-session"><AppText variant="label" tone="primaryText">Тренировка продолжается · {formatWorkoutClock(elapsedWorkoutTime(activeSession, now))}</AppText><AppText variant="cardTitle">{activeSession.name ?? active.fallbackName ?? 'Тренировка'}</AppText><Button label="Продолжить тренировку" onPress={openActive} testID="workouts-resume" /></View></Card>}
      {!state.loading && <Button label="Создать тренировку" disabled={!!state.error || state.blocked} onPress={create} testID="workouts-create" />}
      {!!state.error && <><WorkoutError message={state.error} />{!state.blocked && <Button label="Повторить загрузку" variant="secondary" onPress={() => void controller.load()} testID="workouts-retry" />}</>}
      {state.loading ? <ActivityIndicator color={t.colors.primaryText} accessibilityLabel="Загрузка тренировок" /> : !state.error && !state.templates.length ? <Card><View style={styles.empty} testID="workouts-empty">
        <Image source={mascotAssets.workout} resizeMode="contain" style={styles.mascot} accessible={false} />
        <AppText variant="sectionTitle" align="center" maxFontSizeMultiplier={t.accessibility.headingTextScale}>Всё начинается с плана</AppText>
        <AppText tone="textSecondary" align="center" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>Выберите упражнения и добавьте цели для подходов. Ваша программа будет всегда под рукой.</AppText>
      </View></Card> : <>
        <View style={styles.section} testID="workout-template-list">{state.templates.map(template => <Card key={template.id} padding="compact"><View style={styles.template}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Редактировать: ${template.name}. ${exerciseCount(template.exercises.length)}`} disabled={!!state.busyId}
            onPress={() => router.push({ pathname: '/workout-builder', params: { id: template.id } })} testID={`workout-template-${template.id}`} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
            <View style={styles.flex}>
              <AppText variant="cardTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{template.name}</AppText>
              <AppText variant="bodySecondary" tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{exerciseCount(template.exercises.length)}</AppText>
              <AppText variant="caption" tone="textTertiary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>Изменено {formatTemplateDate(template.updatedAt)}</AppText>
            </View><Icon name="chevron" size="small" />
          </Pressable>
          <IconButton icon="trash" label={`Удалить тренировку ${template.name}`} variant="ghost" disabled={!!state.busyId || state.blocked} onPress={() => setDeleting(template)} testID={`workout-delete-${template.id}`} />
        </View><Button label="Начать тренировку" variant="secondary" disabled={startDisabled || !template.exercises.length || !!state.busyId} onPress={() => void start(template.id)} testID={`workout-start-${template.id}`} /></Card>)}</View>
      </>}
      <Pressable accessibilityRole="button" accessibilityLabel="Каталог упражнений. 60 упражнений с иллюстрациями" onPress={() => router.push('/exercises')} testID="workouts-exercises" style={({ pressed }) => pressed && styles.pressed}>
        <Card><View style={styles.link}>
          <View style={styles.icon}><Icon name="workouts" color={t.colors.primaryText} /></View>
          <View style={styles.flex}><AppText variant="cardTitle">Каталог упражнений</AppText><AppText variant="bodySecondary" tone="textSecondary">60 упражнений с техникой</AppText></View>
          <Icon name="chevron" size="small" />
        </View></Card>
      </Pressable>
    </Screen>
    {deleting && <WorkoutConfirmation title="Удалить тренировку?" message={`«${deleting.name}» будет удалена. История выполненных тренировок сохранится.`} action="Удалить тренировку" busy={!!state.busyId} onCancel={() => setDeleting(null)} onConfirm={() => { void controller.remove(deleting).then(() => setDeleting(null)); }} />}
    {resumeOffer && <WorkoutConfirmation title="Тренировка уже идёт" message={`Продолжить «${activeSession?.name ?? 'Тренировка'}»? Одновременно можно выполнять одну тренировку.`} action="Продолжить тренировку" actionVariant="primary" cancelLabel="Позже" onCancel={() => setResumeOffer(false)} onConfirm={() => { setResumeOffer(false); openActive(); }} />}
    {reload && <WorkoutConfirmation title="Обновить данные?" message="Неподтверждённое действие и незаписанный ввод будут отброшены. Сохранённые результаты загрузятся заново." action="Обновить" busy={activeBusy} onCancel={() => setReload(false)} onConfirm={() => { void activeWorkoutUI.reloadConfirmed().then(() => setReload(false)); }} />}
  </>;
}
const styles = StyleSheet.create({
  content: { gap: t.spacing.xxl, paddingTop: t.spacing.lg }, section: { gap: t.spacing.md }, flex: { flex: 1, gap: t.spacing.xs, minWidth: 0 },
  empty: { gap: t.spacing.lg }, mascot: { width: 104, height: 104, alignSelf: 'center' },
  template: { flexDirection: 'row', alignItems: 'center' }, open: { flex: 1, minWidth: t.size.touchTarget, minHeight: t.size.touchTarget, flexDirection: 'row', gap: t.spacing.md, alignItems: 'center', padding: t.spacing.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md }, pressed: { opacity: t.opacity.pressed },
  icon: { width: t.size.touchTarget, height: t.size.touchTarget, borderRadius: t.radii.control, backgroundColor: t.colors.primarySubtle, alignItems: 'center', justifyContent: 'center' },
});
