import { workoutText } from '../model/workoutText';
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { activeWorkoutUI } from '../../../application/workouts/workouts';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { hasSetChanges } from '../application/activeWorkoutDraft';
import type { ActiveSetForm } from '../application/ActiveWorkoutUIController';
import type { ExecutionSet, WorkoutSessionExercise } from '../domain/workout';
import { formatRecordedSet } from '../model/activeWorkoutPresentation';
import { targetFields, targetLabels } from '../model/workoutBuilder';
export function WorkoutTextAction({ label, accessibilityLabel = label, onPress, disabled, testID }: {
  label: string; accessibilityLabel?: string; onPress: () => void; disabled?: boolean; testID?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress} testID={testID} style={({ pressed }) => [styles.textAction, pressed && { opacity: t.opacity.pressed }]}><AppText variant="label" tone={disabled ? 'disabledText' : 'primaryText'} maxFontSizeMultiplier={t.accessibility.controlTextScale}>{label}</AppText></Pressable>;
}

export function ActiveWorkoutSet({ entry, exerciseName, slot, form, disabled, onInputFocus }: {
  entry: WorkoutSessionExercise; exerciseName: string; slot: ExecutionSet; form: ActiveSetForm; disabled: boolean; onInputFocus: () => void;
}) {
  const { fontScale } = useWindowDimensions(), result = entry.sets.find(set => set.id === slot.resultSetId), editable = slot.status === 'pending' || form.editing;
  const dirty = hasSetChanges(form);
  const title = workoutText("Подход $1$2", slot.order + 1, slot.source === 'extra' ? workoutText(" · дополнительный") : '');
  const context = `${title}. ${exerciseName}`;
  const status = dirty ? workoutText("Черновик") : slot.status === 'completed' ? workoutText("Записан") : slot.status === 'skipped' ? workoutText("Пропущен") : workoutText("Ожидает");
  const saveLabel = form.editing ? workoutText("Сохранить результат") : workoutText("Записать подход");
  const resetLabel = form.editing ? workoutText("Отмена правки") : workoutText("Сбросить ввод");
  const record = async () => {
    const saved = await activeWorkoutUI.record(slot.id);
    if (Platform.OS !== 'ios' || saved.ok || saved.error !== 'invalidSet') return;
    const errors = activeWorkoutUI.getSnapshot().forms[slot.id]?.errors;
    if (!errors) return;
    const messages = targetFields(entry.trackingType).flatMap(field => errors[field] ? [`${targetLabels[field]}. ${errors[field]}`] : []);
    if (messages.length) AccessibilityInfo.announceForAccessibility(`${context}. ${messages.join(' ')}`);
  };

  return <View style={[styles.set, slot.status === 'completed' && styles.completed]} testID={`active-set-${slot.id}`}>
    <View accessible accessibilityRole="header" accessibilityLabel={`${title}. ${status}`} style={styles.row}>
      <AppText variant="label" style={styles.flex}>{title}</AppText>
      <AppText variant="caption" tone={!dirty && slot.status === 'completed' ? 'success' : 'textSecondary'}>{!dirty && slot.status === 'completed' ? '✓ ' : ''}{status}</AppText>
    </View>
    {editable ? <>
      <View style={styles.fields}>{targetFields(entry.trackingType).map(field => <View key={field} style={[styles.field, fontScale > 1.3 && styles.full]}>
        <AppText variant="caption" tone="textSecondary">{targetLabels[field]}{field === 'weight' ? workoutText(" · необяз.") : ''}</AppText>
        <TextInput value={form.inputs[field]} onChangeText={value => activeWorkoutUI.text(slot.id, field, value)} onFocus={onInputFocus} editable={!disabled} accessibilityState={{ disabled }} keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} inputAccessoryViewButtonLabel={workoutText("Готово")} placeholder="—" placeholderTextColor={t.colors.textTertiary} maxLength={20} maxFontSizeMultiplier={t.accessibility.controlTextScale} accessibilityLabel={`${targetLabels[field]}${field === 'weight' ? workoutText(", необязательно") : ''}. ${context}${form.errors[field] ? `. ${form.errors[field]}` : ''}`} style={[styles.input, form.errors[field] && styles.invalid]} testID={`active-input-${slot.id}-${field}`} />
        {!!form.errors[field] && <AppText variant="caption" tone="destructive" accessibilityLiveRegion="polite" testID={`active-input-error-${slot.id}-${field}`}>{form.errors[field]}</AppText>}
      </View>)}</View>
      <Button label={saveLabel} accessibilityLabel={`${saveLabel}. ${context}`} variant={form.editing ? 'secondary' : 'primary'} disabled={disabled} onPress={() => void record()} testID={`active-record-${slot.id}`} />
      <View style={styles.row}>{slot.status === 'pending' && !dirty && <WorkoutTextAction label={workoutText("Пропустить")} accessibilityLabel={workoutText("Пропустить. $1", context)} disabled={disabled} onPress={() => void activeWorkoutUI.skip(slot.id)} testID={`active-skip-${slot.id}`} />}
        {(dirty || form.editing) && <WorkoutTextAction label={resetLabel} accessibilityLabel={`${resetLabel}. ${context}`} disabled={disabled} onPress={() => activeWorkoutUI.resetForm(slot.id)} testID={`active-reset-${slot.id}`} />}</View>
    </> : <View style={styles.row}><AppText variant="bodySecondary" style={styles.flex} tone="textSecondary">{result ? formatRecordedSet(result) : workoutText("Без результата")}</AppText>{result && <WorkoutTextAction label={workoutText("Изменить")} accessibilityLabel={workoutText("Изменить. $1", context)} disabled={disabled} onPress={() => activeWorkoutUI.edit(slot.id)} testID={`active-edit-${slot.id}`} />}</View>}
  </View>;
}
const styles = StyleSheet.create({
  set: { padding: t.spacing.sm, borderRadius: t.radii.control, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.xs }, completed: { backgroundColor: t.colors.successSubtle }, row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, field: { flexBasis: '44%', flexGrow: 1, gap: t.spacing.xs }, full: { flexBasis: '100%' },
  input: { ...t.typography.body, minHeight: t.size.touchTarget, minWidth: t.size.touchTarget, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, borderRadius: t.radii.small, backgroundColor: t.colors.surface, color: t.colors.text, borderWidth: 1, borderColor: 'transparent' }, invalid: { borderColor: t.colors.destructive },
  textAction: { minHeight: t.size.touchTarget, minWidth: t.size.touchTarget, paddingHorizontal: t.spacing.sm, justifyContent: 'center' },
});
