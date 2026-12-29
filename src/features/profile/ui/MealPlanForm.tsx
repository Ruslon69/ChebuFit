import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { mealTypes, type MealType } from '../../nutrition';
import { getNutritionMessages } from '../../nutrition/model/messages';
import { getProfileMessages } from '../model/messages';
import { appConfig } from '../../../shared/config/app';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';

type Props = {
  value: readonly MealType[];
  onSave: (meals: readonly MealType[]) => Promise<{ ok: boolean }>;
};

export function MealPlanForm({ value, onSave }: Props) {
  const copy = getProfileMessages(appConfig.defaultLocale);
  const { meals } = getNutritionMessages(appConfig.defaultLocale);
  const [draft, setDraft] = useState<readonly MealType[] | null>(null);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const lock = useRef(false);
  const selected = draft ?? value;
  const changed = mealTypes.some(meal => selected.includes(meal) !== value.includes(meal));
  const save = async () => {
    if (lock.current || !changed) return;
    lock.current = true;
    Keyboard.dismiss();
    setStatus('saving');
    try {
      const result = await onSave(selected);
      if (result.ok) setDraft(null);
      setStatus(result.ok ? 'saved' : 'failed');
    } catch { setStatus('failed'); }
    finally { lock.current = false; }
  };
  return <View style={styles.group}>
    {mealTypes.map(meal => {
      const checked = selected.includes(meal);
      return <Pressable key={meal} accessibilityRole="checkbox" aria-checked={checked} accessibilityLabel={meals[meal]}
        accessibilityState={{ checked, disabled: status === 'saving' }} disabled={status === 'saving'}
        testID={'profile-plan-' + meal} style={({ pressed }) => [styles.row, checked && styles.selected, pressed && styles.pressed]}
        onPress={() => {
          setStatus('idle');
          setDraft(checked ? selected.filter(item => item !== meal) : [...selected, meal]);
        }}>
        <AppText variant="label" style={styles.label} tone={checked ? 'primaryText' : 'text'}>{meals[meal]}</AppText>
        {checked ? <Icon name="check" color={t.colors.primaryText} /> : <View style={styles.circle} />}
      </Pressable>;
    })}
    {status === 'failed' && <AppText accessibilityRole="alert" tone="destructive">{copy.saveFailed}</AppText>}
    {status === 'saved' && <AppText tone="success" accessibilityLiveRegion="polite">{value.length ? copy.saved : copy.planOff}</AppText>}
    <Button label={copy.savePlan} variant="secondary" disabled={!changed} loading={status === 'saving'}
      testID="profile-save-plan" onPress={() => void save()} />
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: t.spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: t.size.button, padding: t.spacing.md,
    borderRadius: t.radii.control, backgroundColor: t.colors.surfaceSecondary, gap: t.spacing.sm },
  label: { flex: 1 },
  circle: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: t.colors.textSecondary, marginHorizontal: 2 },
  selected: { backgroundColor: t.colors.primarySubtle },
  pressed: { opacity: t.opacity.pressed },
});
