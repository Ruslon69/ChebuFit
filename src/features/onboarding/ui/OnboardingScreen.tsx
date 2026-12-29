import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, Image, Keyboard, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import { mascotAssets } from '../../../shared/assets/mascot';
import { useLocale } from '../../../shared/i18n/useMessages';
import { LanguagePicker } from '../../../shared/i18n/LanguagePicker';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { ProgressBar } from '../../../shared/ui/ProgressBar';
import { Screen } from '../../../shared/ui/Screen';
import { getProfileMessages } from '../../profile/model/messages';
import {
  validateNameDraft, validateNutritionGoalsDraft, validateWaterGoalDraft, type SettingDraft, type SettingErrors,
} from '../../profile/model/settings';
import { ProfileFields, profileFields, useProfileInputs } from '../../profile/ui/ProfileFields';
import type { createFirstRun } from '../model/firstRun';
import { getSetupMessages } from '../model/messages';

type Props = {
  initial: SettingDraft;
  complete: ReturnType<typeof createFirstRun>['complete'];
  onOpen: () => void;
};

export function OnboardingScreen({ initial, complete, onOpen }: Props) {
  const locale = useLocale();
  const copy = getSetupMessages(locale);
  const labels = getProfileMessages(locale);
  const fields = profileFields(locale);
  const steps = [
    { title: copy.name, help: copy.intro, image: mascotAssets.greeting, fields: fields.name, validate: validateNameDraft },
    { title: copy.water, help: copy.waterHelp, image: mascotAssets.water, fields: fields.water, validate: validateWaterGoalDraft },
    { title: copy.nutrition, help: copy.nutritionHelp, image: mascotAssets.nutrition, fields: fields.nutrition, validate: validateNutritionGoalsDraft },
  ];

  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<SettingErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState<'skip' | 'finish' | null>(null);
  const lock = useRef(false);
  const inputs = useProfileInputs();
  const { height } = useWindowDimensions();
  const step = steps[index];
  const last = index === steps.length - 1;

  function move(to: number) {
    Keyboard.dismiss();
    setIndex(to);
    setErrors({});
    setFailure(null);
    AccessibilityInfo.announceForAccessibility(steps[to].title);
  }

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (lock.current) return true;
      if (!index) return false;
      move(index - 1);
      return true;
    });
    return () => listener.remove();
  }, [index]);

  function invalid(issues: SettingErrors) {
    setErrors(issues);
    const id = step.fields.find(field => issues[field.id])?.id;
    if (id) {
      inputs.current[id]?.focus();
      AccessibilityInfo.announceForAccessibility(labels.errors[id]);
    }
  }

  async function advance(skip = false) {
    if (lock.current) return;
    if (!skip) {
      const result = step.validate(draft);
      if (!result.ok) return invalid(result.errors);
      if (!last) return move(index + 1);
    }
    lock.current = true;
    setSaving(skip ? 'skip' : 'finish');
    setFailure(null);
    try {
      const result = await complete(skip ? undefined : draft);
      if (result.ok) {
        Keyboard.dismiss();
        onOpen();
        return;
      }
      setSaving(null);
      if (result.errors) return invalid(result.errors);
      setFailure(skip ? copy.skipError : copy.saveError);
    } finally { lock.current = false; }
  }

  return (
    <Screen key={index} scroll keyboardAware testID="onboarding-screen" contentContainerStyle={styles.page}>
      {index === 0 && <LanguagePicker />}
      <View style={styles.top}>
        <AppText variant="cardTitle" tone="primaryText">ChebuFit</AppText>
        <AppText variant="label" tone="textSecondary">{copy.step(index + 1)}</AppText>
      </View>
      <ProgressBar value={(index + 1) / steps.length} label={copy.step(index + 1)} />
      <View style={styles.main}>
        <Image accessible={false} resizeMode="contain" source={step.image}
          style={{ width: '100%', height: Math.min(last ? 116 : 224, height * (last ? 0.14 : 0.26)) }} />
        <AppText variant="pageTitle" align="center">{step.title}</AppText>
        <AppText tone="textSecondary" align="center">{step.help}</AppText>
        <View style={styles.form}>
          <ProfileFields fields={step.fields} inputs={inputs} draft={draft} errors={errors} disabled={!!saving}
            onChange={(id, value) => {
              setDraft(current => ({ ...current, [id]: value }));
              setErrors(current => ({ ...current, [id]: undefined }));
              setFailure(null);
            }} />
        </View>
      </View>
      {failure && <AppText tone="destructive" accessibilityRole="alert" accessibilityLiveRegion="polite">{failure}</AppText>}
      <Button label={last ? copy.finish : copy.next} loading={saving === 'finish'} disabled={saving === 'skip'}
        onPress={() => { void advance(); }} testID="onboarding-next" />
      {index === 0
        ? <Button variant="ghost" label={copy.skip} loading={saving === 'skip'}
            onPress={() => { void advance(true); }} testID="onboarding-skip" />
        : <Button variant="ghost" label={copy.back} disabled={!!saving}
            onPress={() => move(index - 1)} testID="onboarding-back" />}
      {failure && <Button variant="secondary" label={copy.open} onPress={onOpen} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: t.spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.md },
  main: { flexGrow: 1, justifyContent: 'center', gap: t.spacing.md, paddingVertical: t.spacing.md },
  form: { backgroundColor: t.colors.surface, borderRadius: t.radii.card, padding: t.spacing.lg, marginTop: t.spacing.sm },
});
