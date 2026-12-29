import { useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import type { AppLocale } from '../../../shared/i18n/messages';
import { appConfig } from '../../../shared/config/app';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { getProfileMessages } from '../model/messages';
import type { ProfileFieldId, SettingDraft, SettingErrors } from '../model/settings';

export type Field = { id: ProfileFieldId; label: string; unit?: string; wide?: boolean };

export function profileFields(locale: AppLocale) {
  const copy = getProfileMessages(locale);
  return {
    name: [{ id: 'name', label: copy.name, wide: true }],
    water: [{ id: 'water', label: copy.water, unit: copy.litresPerDay, wide: true }],
    nutrition: [
      { id: 'energy', label: copy.energy, unit: copy.kcal, wide: true },
      { id: 'protein', label: copy.protein, unit: copy.grams },
      { id: 'fat', label: copy.fat, unit: copy.grams },
      { id: 'carbs', label: copy.carbs, unit: copy.grams },
    ],
  } satisfies Record<string, Field[]>;
}

export function useProfileInputs() {
  const inputs = useRef<Partial<Record<ProfileFieldId, ComponentRef<typeof TextInput> | null>>>({});
  return inputs;
}

type Props = {
  fields: readonly Field[];
  inputs: ReturnType<typeof useProfileInputs>;
  draft: SettingDraft;
  errors: SettingErrors;
  disabled: boolean;
  onChange: (field: ProfileFieldId, text: string) => void;
};

export function ProfileFields({ fields, inputs, draft, errors, disabled, onChange }: Props) {
  const copy = getProfileMessages(appConfig.defaultLocale);
  const { fontScale } = useWindowDimensions();
  const large = fontScale > 1.3;
  const [focused, setFocused] = useState<ProfileFieldId | null>(null);
  return (
    <View style={styles.fields}>
      {fields.map(field => <View key={field.id} style={[styles.field, (field.wide || large) && styles.wide]}>
        <View style={styles.labelRow}>
          <AppText variant="label" maxFontSizeMultiplier={t.accessibility.controlTextScale} nativeID={`profile-label-${field.id}`}>
            {large && field.unit ? `${field.label}, ${field.unit}` : field.label}
          </AppText>
          {focused === field.id && field.unit && (
            <Pressable accessibilityRole="button" onPress={() => Keyboard.dismiss()} style={styles.done} testID="profile-keyboard-done">
              <AppText variant="label" tone="primaryText" maxFontSizeMultiplier={t.accessibility.controlTextScale}>{copy.done}</AppText>
            </Pressable>
          )}
        </View>
        <View style={[styles.inputRow, errors[field.id] && styles.invalid]}>
          <TextInput
            ref={input => { inputs.current[field.id] = input; }}
            value={draft[field.id] ?? ''} editable={!disabled}
            onChangeText={text => onChange(field.id, text)}
            style={styles.input} maxLength={field.id === 'name' ? 60 : 20}
            keyboardType={field.id === 'name' ? 'default' : 'decimal-pad'}
            autoCorrect={false} autoCapitalize={field.id === 'name' ? 'words' : 'none'}
            accessibilityLabel={`${field.label}${field.unit ? ', ' + field.unit : ''}${errors[field.id] ? '. ' + copy.errors[field.id] : ''}`}
            onFocus={() => setFocused(field.id)} onBlur={() => setFocused(current => current === field.id ? null : current)}
            returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()}
            inputAccessoryViewButtonLabel={field.unit ? copy.done : undefined}
            maxFontSizeMultiplier={t.accessibility.controlTextScale} testID={`profile-input-${field.id}`}
          />
          {!large && field.unit && <AppText variant="bodySecondary" tone="textSecondary">{field.unit}</AppText>}
        </View>
        {errors[field.id] && <AppText variant="bodySecondary" tone="destructive" accessibilityLiveRegion="polite" testID={`profile-error-${field.id}`}>{copy.errors[field.id]}</AppText>}
      </View>)}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.md },
  field: { flexGrow: 1, width: '45%', minWidth: t.size.touchTarget + t.spacing.xl, gap: t.spacing.sm }, wide: { width: '100%' },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.spacing.sm },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radii.control, paddingHorizontal: t.spacing.md, borderWidth: t.stroke.thin, borderColor: t.colors.surfaceSecondary },
  invalid: { borderColor: t.colors.destructive },
  input: { ...t.typography.body, color: t.colors.text, minHeight: t.size.button, paddingVertical: t.spacing.md, flex: 1, minWidth: 0 },
  done: { minHeight: t.size.touchTarget, minWidth: t.size.touchTarget, justifyContent: 'center' },
});
