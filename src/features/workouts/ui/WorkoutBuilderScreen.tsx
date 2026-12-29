import { workoutText } from '../model/workoutText';
import { currentLocale } from '../../../shared/i18n/locale';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { uuid } from 'expo';
import { AccessibilityInfo, ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { workoutService } from '../../../application/workouts/workouts';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { IconButton } from '../../../shared/ui/IconButton';
import { Screen } from '../../../shared/ui/Screen';
import { createWorkoutBuilderController } from '../application/WorkoutBuilderController';
import { exerciseCount, firstBuilderError, targetFields, targetLabels } from '../model/workoutBuilder';
import { descriptionMinimumHeight, workoutFooterBottomPadding } from '../model/workoutBuilderLayout';
import { ExerciseArtwork } from './ExerciseArtwork';
import { WorkoutExercisePicker } from './WorkoutExercisePicker';
import { WorkoutConfirmation, WorkoutError } from './WorkoutFeedback';

export function WorkoutBuilderScreen({ id }: { id?: string }) {
  const controller = useMemo(() => createWorkoutBuilderController(workoutService, exerciseCatalog, { id, nextId: () => uuid.v4(), now: () => new Date().toISOString() }), [id]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot), router = useRouter(), insets = useSafeAreaInsets(), { fontScale } = useWindowDimensions();
  const [picker, setPicker] = useState(false), [keyboard, setKeyboard] = useState(false), [allowLeave, setAllowLeave] = useState(false), [leave, setLeave] = useState<(() => void) | null>(null);
  const [descriptionHeight, setDescriptionHeight] = useState(0);
  const headerHeight = useHeaderHeight();
  useEffect(() => { void controller.load(); }, [controller]);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true)), hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const disablePrevention = usePreventRemove(!allowLeave && (state.dirty || state.busy), ({ repeat }) => { if (!state.busy) { Keyboard.dismiss(); setLeave(() => repeat); } });
  const back = () => router.canGoBack() ? router.back() : router.replace('/workouts');
  const save = async () => {
    Keyboard.dismiss();
    if (await controller.save()) { setAllowLeave(true); disablePrevention(); back(); return; }
    if (Platform.OS === 'ios') {
      const { draft, errors, error } = controller.getSnapshot();
      const message = (draft && firstBuilderError(draft, errors, exerciseCatalog)) || error;
      if (message) AccessibilityInfo.announceForAccessibility(message);
    }
  };
  const draft = state.draft, editable = !state.busy && !state.saved;
  const move = (id: string, direction: -1 | 1) => {
    controller.moveExercise(id, direction);
    const entries = controller.getSnapshot().draft?.template.exercises ?? [], index = entries.findIndex(entry => entry.id === id);
    if (index >= 0) {
      const name = exerciseCatalog.getById(entries[index].exerciseId)?.content[currentLocale()]?.name ?? workoutText("Упражнение");
      AccessibilityInfo.announceForAccessibility(workoutText("$1. Позиция $2 из $3", name, index + 1, entries.length));
    }
  };
  const error = (key: string) => state.errors[key] ? <AppText variant="caption" tone="destructive" accessibilityLiveRegion="polite" maxFontSizeMultiplier={t.accessibility.bodyTextScale} testID={`builder-error-${key}`}>{state.errors[key]}</AppText> : null;
  return <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={headerHeight} testID="workout-builder-root">
    <Stack.Screen options={{ headerLeft: () => <IconButton icon="chevronLeft" variant="ghost" label={workoutText("Назад к тренировкам")} onPress={back} disabled={state.busy} testID="builder-back" />,
      headerRight: () => keyboard ? <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} style={styles.done} testID="builder-keyboard-done"><AppText variant="label" tone="primaryText">{workoutText("Готово")}</AppText></Pressable> : null }} />
    <Screen scroll keyboardAware automaticallyAdjustKeyboardInsets={false} edges={['left', 'right']} contentContainerStyle={styles.content} testID="workout-builder-screen">
      {!!state.error && <WorkoutError message={state.error} />}
      {state.status === 'loading' ? <ActivityIndicator color={t.colors.primaryText} accessibilityLabel={workoutText("Загрузка редактора")} /> : state.status !== 'ready' || !draft ? <>
        {state.status === 'failed' && !state.blocked && <Button label={workoutText("Повторить загрузку")} variant="secondary" onPress={() => void controller.load()} testID="builder-retry" />}
        <Button label={workoutText("К тренировкам")} variant="ghost" onPress={back} />
      </> : <>
        <View style={styles.intro}><AppText variant="pageTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{workoutText("Ваша программа")}</AppText><AppText tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{workoutText("Соберите тренировку под себя.")}</AppText></View>
        <Card><View style={styles.fields}>
          <View style={styles.field}><AppText variant="label">{workoutText("Название")}</AppText><TextInput value={draft.name} onChangeText={value => controller.text('name', value)} editable={editable} placeholder={workoutText("Например, Сила · всё тело")} placeholderTextColor={t.colors.textTertiary}
            style={[styles.input, state.errors.name && styles.invalid]} maxLength={120} accessibilityLabel={workoutText("Название тренировки, обязательно$1", state.errors.name ? `. ${state.errors.name}` : '')} accessibilityState={{ disabled: !editable }} maxFontSizeMultiplier={t.accessibility.controlTextScale} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} testID="builder-name" />{error('name')}</View>
          <View style={styles.field}><AppText variant="label" tone="textSecondary">{workoutText("Описание · необязательно")}</AppText><View>
            {/* Independent text measurement also shrinks correctly after controlled value changes. */}
            <AppText style={styles.descriptionMeasure} maxFontSizeMultiplier={t.accessibility.controlTextScale} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
              onLayout={event => setDescriptionHeight(event.nativeEvent.layout.height)}>{draft.description + '\u200b'}</AppText>
            <TextInput value={draft.description} onChangeText={value => controller.text('description', value)} editable={editable} placeholder={workoutText("Фокус или заметка к программе")} placeholderTextColor={t.colors.textTertiary}
            style={[styles.input, styles.description, { height: Math.max(descriptionHeight, descriptionMinimumHeight(fontScale)) }, state.errors.description && styles.invalid]} multiline scrollEnabled={false} textAlignVertical="top"
            maxLength={2000} accessibilityLabel={workoutText("Описание тренировки, необязательно$1", state.errors.description ? `. ${state.errors.description}` : '')} accessibilityState={{ disabled: !editable }} maxFontSizeMultiplier={t.accessibility.controlTextScale}
            returnKeyType="default" submitBehavior="newline" testID="builder-description" /></View>{error('description')}</View>
        </View></Card>
        <View style={styles.intro}><AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{workoutText("Упражнения")}</AppText><AppText variant="bodySecondary" tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{workoutText("Любые цели можно оставить пустыми. Вес всегда необязателен.")}</AppText></View>
        {!draft.template.exercises.length && <Card><AppText tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{workoutText("Добавьте первое упражнение из каталога.")}</AppText></Card>}
        {draft.template.exercises.map((entry, index) => {
          const exercise = exerciseCatalog.getById(entry.exerciseId);
          const exerciseName = exercise?.content[currentLocale()]?.name ?? workoutText("Недоступное упражнение");
          const exerciseContext = workoutText("$1. Упражнение $2 из $3", exerciseName, index + 1, draft.template.exercises.length);
          return <Card key={entry.id} padding="compact" testID={`builder-exercise-${entry.id}`}><View style={styles.exercise}>
            <View style={styles.exerciseHeader}><ExerciseArtwork media={exercise?.media} context="thumbnail" /><View style={styles.flex}><AppText variant="cardTitle" accessibilityRole="header" accessibilityLabel={exerciseContext} maxFontSizeMultiplier={t.accessibility.headingTextScale}>{exerciseName}</AppText><AppText variant="caption" tone="textSecondary">{exercise?.catalogNumber}</AppText></View></View>
            <View style={styles.order}><AppText variant="caption" tone="textSecondary" style={styles.flex}>{workoutText("Порядок")} {index + 1} {workoutText("из")} {draft.template.exercises.length}</AppText>
              <View style={styles.orderButtons}>
                <IconButton icon="arrowUp" variant="ghost" label={workoutText("Переместить выше. $1. Позиция $2 из $3", exerciseName, index + 1, draft.template.exercises.length)} disabled={!editable || index === 0} onPress={() => move(entry.id, -1)} testID={`builder-up-${entry.id}`} />
                <View style={styles.orderDivider} />
                <IconButton icon="arrowDown" variant="ghost" label={workoutText("Переместить ниже. $1. Позиция $2 из $3", exerciseName, index + 1, draft.template.exercises.length)} disabled={!editable || index === draft.template.exercises.length - 1} onPress={() => move(entry.id, 1)} testID={`builder-down-${entry.id}`} />
              </View>
              <IconButton icon="trash" variant="ghost" label={workoutText("Убрать упражнение. $1. Позиция $2 из $3", exerciseName, index + 1, draft.template.exercises.length)} disabled={!editable} onPress={() => controller.removeExercise(entry.id)} testID={`builder-remove-${entry.id}`} />
            </View>
            {entry.plannedSets.map((set, setIndex) => <View key={set.id} style={styles.set} testID={`builder-set-${set.id}`}>
              <View style={styles.setHeader}><AppText variant="label" accessibilityRole="header" accessibilityLabel={workoutText("Подход $1. $2", setIndex + 1, exerciseContext)} style={styles.flex}>{workoutText("Подход")} {setIndex + 1}</AppText><IconButton icon="minus" variant="ghost" label={workoutText("Удалить подход $1. $2", setIndex + 1, exerciseContext)} disabled={!editable} onPress={() => controller.removeSet(entry.id, set.id)} testID={`builder-remove-set-${set.id}`} /></View>
              <View style={styles.targets}>{targetFields(exercise?.trackingType ?? 'weightReps').map(field => {
                const errorKey = `${set.id}.${field}`;
                const fieldError = state.errors[errorKey];
                return <View key={field} style={[styles.target, fontScale > 1.3 && styles.fullTarget]}>
                <AppText variant="caption" tone="textSecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{targetLabels[field]}</AppText>
                <TextInput value={draft.inputs[set.id][field]} onChangeText={value => controller.target(set.id, field, value)} editable={editable} placeholder="—" placeholderTextColor={t.colors.textTertiary} maxLength={20}
                  keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'} returnKeyType="done" inputAccessoryViewButtonLabel={workoutText("Готово")} onSubmitEditing={() => Keyboard.dismiss()} style={[styles.input, styles.targetInput, fieldError && styles.invalid]} maxFontSizeMultiplier={t.accessibility.controlTextScale}
                  accessibilityLabel={workoutText("$1, необязательно. Подход $2. $3$4", targetLabels[field], setIndex + 1, exerciseContext, fieldError ? `. ${fieldError}` : '')} accessibilityState={{ disabled: !editable }} testID={`builder-target-${set.id}-${field}`} />
                {error(errorKey)}
              </View>;
              })}</View>
            </View>)}
            <Button label={workoutText("Добавить подход")} accessibilityLabel={workoutText("Добавить подход. $1", exerciseContext)} variant="ghost" disabled={!editable} onPress={() => controller.addSet(entry.id)} testID={`builder-add-set-${entry.id}`} />
          </View></Card>;
        })}
        {error('form')}
        <Button label={workoutText("Добавить упражнения")} variant="secondary" disabled={!editable} onPress={() => { Keyboard.dismiss(); setPicker(true); }} testID="builder-add-exercises" />
        {!!Object.keys(state.errors).length && <WorkoutError message={workoutText("Проверьте отмеченные поля.")} />}
      </>}
    </Screen>
    {state.status === 'ready' && draft && <View testID="builder-save-footer" style={[styles.footer, { paddingBottom: workoutFooterBottomPadding(insets.bottom, keyboard), paddingLeft: t.spacing.page + insets.left, paddingRight: t.spacing.page + insets.right }]}>
      <View style={styles.footerContent}>{!keyboard && <AppText variant="caption" tone="textSecondary" align="center" testID="builder-save-status">{exerciseCount(draft.template.exercises.length)} · {state.busy ? workoutText("Сохраняем…") : state.dirty ? workoutText("Есть несохранённые изменения") : id ? workoutText("Все изменения сохранены") : workoutText("Новый шаблон")}</AppText>}
        <Button label={workoutText("Сохранить тренировку")} loading={state.busy} disabled={state.blocked || state.saved} onPress={() => void save()} testID="builder-save" />
      </View>
    </View>}
    {picker && <WorkoutExercisePicker onAdd={controller.addExercises} onClose={() => setPicker(false)} />}
    {leave && <WorkoutConfirmation title={workoutText("Выйти без сохранения?")} message={workoutText("Изменения в этой тренировке будут потеряны.")} action={workoutText("Выйти без сохранения")} onCancel={() => setLeave(null)} onConfirm={() => { setAllowLeave(true); leave(); setLeave(null); }} />}
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: t.colors.background }, content: { gap: t.spacing.xl, paddingTop: t.spacing.lg }, intro: { gap: t.spacing.sm },
  fields: { gap: t.spacing.xl }, field: { gap: t.spacing.sm }, input: { ...t.typography.body, color: t.colors.text, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radii.control, minWidth: t.size.touchTarget, minHeight: t.size.button, paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.md, borderWidth: t.stroke.thin, borderColor: 'transparent' },
  invalid: { borderColor: t.colors.destructive }, exercise: { gap: t.spacing.sm }, exerciseHeader: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  description: { textAlignVertical: 'top' },
  descriptionMeasure: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, paddingHorizontal: t.spacing.lg + t.stroke.thin, paddingVertical: t.spacing.md + t.stroke.thin },
  orderButtons: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radii.control }, orderDivider: { width: t.stroke.thin, height: t.spacing.xl, backgroundColor: t.colors.border },
  flex: { flex: 1, minWidth: 0 }, order: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm }, set: { backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radii.control, padding: t.spacing.md, gap: t.spacing.xs },
  setHeader: { flexDirection: 'row', alignItems: 'center' }, targets: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md }, target: { flexBasis: '44%', flexGrow: 1, gap: t.spacing.xs }, fullTarget: { flexBasis: '100%' }, targetInput: { backgroundColor: t.colors.surface },
  footer: { backgroundColor: t.colors.surface, paddingTop: t.spacing.md, borderTopWidth: t.stroke.thin, borderTopColor: t.colors.divider }, footerContent: { width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', gap: t.spacing.sm },
  done: { minWidth: t.size.touchTarget, minHeight: t.size.touchTarget, justifyContent: 'center', paddingHorizontal: t.spacing.sm },
});
