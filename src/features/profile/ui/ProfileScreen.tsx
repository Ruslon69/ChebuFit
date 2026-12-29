import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, View } from 'react-native';
import { ProfileFields, profileFields, useProfileInputs, type Field } from './ProfileFields';
import { Stack } from 'expo-router';
import { MealPlanForm } from './MealPlanForm';
import type { MealType, NutritionTargets } from '../../nutrition';
import type { Profile } from '../application/ProfileService';
import { getProfileMessages } from '../model/messages';
import { nameDraft, nutritionGoalsDraft, validateNameDraft, validateNutritionGoalsDraft, validateWaterGoalDraft, waterGoalDraft,
  type SettingDraft, type SettingErrors, type SettingValue, type ValidSetting } from '../model/settings';
import { appConfig } from '../../../shared/config/app';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon, type IconName } from '../../../shared/ui/Icon';
import { Screen } from '../../../shared/ui/Screen';

type SaveResult<T> = { ok: true; value: T } | { ok: false };
type FormProps<T> = {
  id: string; value: T; fields: readonly Field[];
  toDraft: (value: T, locale: typeof appConfig.defaultLocale) => SettingDraft;
  validate: (draft: SettingDraft) => ValidSetting<T>;
  onSave: (value: T) => Promise<SaveResult<T>>;
  label: string; saved?: string;
};

function SettingForm<T>({ id, value, fields, toDraft, validate, onSave, label, saved }: FormProps<T>) {
  const locale = appConfig.defaultLocale, copy = getProfileMessages(locale);
  const [draft, setDraft] = useState(() => toDraft(value, locale));
  const [errors, setErrors] = useState<SettingErrors>({});
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const dirty = useRef(false), lock = useRef(false), mounted = useRef(true);
  const inputs = useProfileInputs();
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { if (!dirty.current) setDraft(toDraft(value, locale)); }, [value, toDraft, locale]);
  const original = toDraft(value, locale);
  const changed = fields.some(field => draft[field.id] !== original[field.id]);
  const save = async () => {
    if (lock.current) return;
    const valid = validate(draft);
    if (!valid.ok) {
      setErrors(valid.errors);
      inputs.current[fields.find(field => valid.errors[field.id])!.id]?.focus();
      return;
    }
    lock.current = true;
    setStatus('saving'); setErrors({}); Keyboard.dismiss();
    try {
      const result = await onSave(valid.value);
      if (!mounted.current) return;
      if (result.ok) {
        dirty.current = false;
        setDraft(toDraft(result.value, locale));
        setStatus('saved');
      } else setStatus('failed');
    } catch { if (mounted.current) setStatus('failed'); }
    finally { lock.current = false; }
  };
  return <View style={styles.section}>
    <ProfileFields fields={fields} inputs={inputs} draft={draft} errors={errors} disabled={status === 'saving'}
      onChange={(id, text) => {
        dirty.current = true;
        setDraft(current => ({ ...current, [id]: text }));
        setErrors(current => ({ ...current, [id]: undefined }));
        setStatus('idle');
      }} />
    {status === 'failed' && <AppText variant="bodySecondary" tone="destructive" accessibilityLiveRegion="polite" testID={`profile-error-${id}-save`}>{copy.saveFailed}</AppText>}
    {status === 'saved' && <AppText variant="bodySecondary" tone="success" accessibilityLiveRegion="polite" testID={`profile-saved-${id}`}>{saved ?? copy.saved}</AppText>}
    <Button label={label} variant="secondary" maxFontSizeMultiplier={t.accessibility.controlTextScale}
      disabled={!changed} loading={status === 'saving'} onPress={() => { void save(); }} testID={`profile-save-${id}`} />
  </View>;
}

function SettingSection({ title, icon, help, status, retry, children }: {
  title: string; icon: IconName; help: string; status: 'loading' | 'error' | 'ready'; retry: () => void; children: ReactNode;
}) {
  const copy = getProfileMessages(appConfig.defaultLocale);
  return <Card><View style={styles.section}>
    <View style={styles.heading}>
      <View style={styles.symbol}><Icon name={icon} color={t.colors.primaryText} /></View>
      <AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale} style={styles.title}>{title}</AppText>
    </View>
    <AppText variant="bodySecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale} tone="textSecondary">{help}</AppText>
    {status === 'loading' ? <ActivityIndicator color={t.colors.primaryText} accessibilityLabel={copy.loading} />
      : status === 'error' ? <View style={styles.section}><AppText tone="destructive">{copy.loadFailed}</AppText><Button label={copy.retry} variant="secondary" onPress={retry} /></View>
      : children}
  </View></Card>;
}

type Props = {
  plan: SettingValue<readonly MealType[]>;
  savePlan: (value: readonly MealType[]) => Promise<SaveResult<readonly MealType[]>>;
  profile: SettingValue<Profile>; nutrition: SettingValue<NutritionTargets>; water: SettingValue<number>;
  retry: () => void;
  saveProfile: (value: Profile) => Promise<SaveResult<Profile>>;
  saveNutrition: (value: NutritionTargets) => Promise<SaveResult<NutritionTargets>>;
  saveWater: (value: number) => Promise<SaveResult<number>>;
};

export function ProfileScreen({ profile, nutrition, plan, savePlan, water, retry, saveProfile, saveNutrition, saveWater }: Props) {
  const copy = getProfileMessages(appConfig.defaultLocale);
  const fields = profileFields(appConfig.defaultLocale);
  return <>
    <Stack.Screen options={{ title: copy.title }} />
    <Screen scroll keyboardAware edges={['left', 'right', 'bottom']} contentContainerStyle={styles.page} testID="profile-screen">
      <AppText tone="textSecondary">{copy.intro}</AppText>
      <SettingSection title={copy.identity} icon="profile" help={copy.nameHelp} status={profile.status} retry={retry}>
        {profile.status === 'ready' && <SettingForm id="name" value={profile.value} fields={fields.name}
          toDraft={nameDraft} validate={validateNameDraft} onSave={saveProfile} label={copy.saveName} />}
      </SettingSection>
      <SettingSection title={copy.waterTitle} icon="water" help={copy.waterHelp} status={water.status} retry={retry}>
        {water.status === 'ready' && <SettingForm id="water" value={water.value} fields={fields.water}
          toDraft={waterGoalDraft} validate={validateWaterGoalDraft} onSave={saveWater} label={copy.saveWater} saved={copy.waterSaved} />}
      </SettingSection>
      <SettingSection title={copy.nutritionTitle} icon="nutrition" help={copy.nutritionHelp} status={nutrition.status} retry={retry}>
        {nutrition.status === 'ready' && <SettingForm id="nutrition" value={nutrition.value} fields={fields.nutrition} toDraft={nutritionGoalsDraft} validate={validateNutritionGoalsDraft} onSave={saveNutrition} label={copy.saveNutrition} />}
      </SettingSection>
      <SettingSection title={copy.planTitle} icon="nutrition" help={copy.planHelp} status={plan.status} retry={retry}>
        {plan.status === 'ready' && <MealPlanForm value={plan.value} onSave={savePlan} />}
      </SettingSection>
    </Screen>
  </>;
}

const styles = StyleSheet.create({
  page: { gap: t.spacing.xl }, section: { gap: t.spacing.lg },
  heading: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  title: { flex: 1 }, symbol: { backgroundColor: t.colors.primarySubtle, padding: t.spacing.md, borderRadius: t.radii.control },
});
