import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { activeWorkoutUI } from '../../../application/workouts/workouts';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import type { ActiveSetForm } from '../application/ActiveWorkoutUIController';
import type { ExecutionSet, WorkoutSessionExercise } from '../domain/workout';
import { formatRecordedSet } from '../model/activeWorkoutPresentation';
import { targetFields, targetLabels } from '../model/workoutBuilder';
export function WorkoutTextAction({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  return <Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }} onPress={onPress} testID={testID} style={({ pressed }) => [styles.textAction, pressed && { opacity: t.opacity.pressed }]}><AppText variant="label" tone={disabled ? 'disabledText' : 'primaryText'} maxFontSizeMultiplier={t.accessibility.controlTextScale}>{label}</AppText></Pressable>;
}
export function ActiveWorkoutSet({ entry, slot, form, disabled, onInputFocus }: { entry: WorkoutSessionExercise; slot: ExecutionSet; form: ActiveSetForm; disabled: boolean; onInputFocus: () => void }) {
  const { fontScale } = useWindowDimensions(), result = entry.sets.find(set => set.id === slot.resultSetId), editable = slot.status === 'pending' || form.editing;
  const dirty = JSON.stringify(form.inputs) !== JSON.stringify(form.baseline);
  return <View style={[styles.set, slot.status === 'completed' && styles.completed]} testID={`active-set-${slot.id}`}>
    <View style={styles.row}><AppText variant="label" style={styles.flex}>Подход {slot.order + 1}{slot.source === 'extra' ? ' · дополнительный' : ''}</AppText><AppText variant="caption" tone={slot.status === 'completed' ? 'success' : 'textSecondary'}>{slot.status === 'completed' ? '✓ Записан' : slot.status === 'skipped' ? 'Пропущен' : 'Ожидает'}</AppText></View>
    {editable ? <>
      <View style={styles.fields}>{targetFields(entry.trackingType).map(field => <View key={field} style={[styles.field, fontScale > 1.3 && styles.full]}>
        <AppText variant="caption" tone="textSecondary">{targetLabels[field]}{field === 'weight' ? ' · необяз.' : ''}</AppText>
        <TextInput value={form.inputs[field]} onChangeText={value => activeWorkoutUI.text(slot.id, field, value)} onFocus={onInputFocus} editable={!disabled} keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'} placeholder="—" placeholderTextColor={t.colors.textTertiary} maxLength={20} maxFontSizeMultiplier={t.accessibility.controlTextScale} accessibilityLabel={`Подход ${slot.order + 1}, ${targetLabels[field]}`} style={[styles.input, form.errors[field] && styles.invalid]} testID={`active-input-${slot.id}-${field}`} />
        {!!form.errors[field] && <AppText variant="caption" tone="destructive" accessibilityLiveRegion="polite" testID={`active-input-error-${slot.id}-${field}`}>{form.errors[field]}</AppText>}
      </View>)}</View>
      <Button label={form.editing ? 'Сохранить результат' : 'Записать подход'} variant={form.editing ? 'secondary' : 'primary'} disabled={disabled} onPress={() => void activeWorkoutUI.record(slot.id)} testID={`active-record-${slot.id}`} />
      <View style={styles.row}>{slot.status === 'pending' && <WorkoutTextAction label="Пропустить" disabled={disabled} onPress={() => void activeWorkoutUI.skip(slot.id)} testID={`active-skip-${slot.id}`} />}
        {(dirty || form.editing) && <WorkoutTextAction label={form.editing ? 'Отмена правки' : 'Сбросить ввод'} disabled={disabled} onPress={() => activeWorkoutUI.resetForm(slot.id)} testID={`active-reset-${slot.id}`} />}</View>
    </> : <View style={styles.row}><AppText variant="bodySecondary" style={styles.flex} tone="textSecondary">{result ? formatRecordedSet(result) : 'Без результата'}</AppText>{result && <WorkoutTextAction label="Изменить" disabled={disabled} onPress={() => activeWorkoutUI.edit(slot.id)} testID={`active-edit-${slot.id}`} />}</View>}
  </View>;
}
const styles = StyleSheet.create({
  set: { padding: t.spacing.sm, borderRadius: t.radii.control, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.xs }, completed: { backgroundColor: t.colors.successSubtle }, row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, field: { flexBasis: '44%', flexGrow: 1, gap: t.spacing.xs }, full: { flexBasis: '100%' },
  input: { ...t.typography.body, minHeight: t.size.touchTarget, minWidth: t.size.touchTarget, paddingHorizontal: t.spacing.md, paddingVertical: t.spacing.sm, borderRadius: t.radii.small, backgroundColor: t.colors.surface, color: t.colors.text, borderWidth: 1, borderColor: 'transparent' }, invalid: { borderColor: t.colors.destructive },
  textAction: { minHeight: t.size.touchTarget, minWidth: t.size.touchTarget, paddingHorizontal: t.spacing.sm, justifyContent: 'center' },
});
