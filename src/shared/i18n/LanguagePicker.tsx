import AsyncStorage from '@react-native-async-storage/async-storage';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { tokens as t } from '../theme/tokens';
import { AppText } from '../ui/AppText';
import { language, localText } from './locale';
import type { AppLocale } from './messages';
import { useLocale } from './useMessages';

export function LanguagePicker() {
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function change(choice: AppLocale) {
    if (busy || choice === locale) return;
    setBusy(true);
    setFailed(!await language.save(AsyncStorage, choice));
    setBusy(false);
  }
  return <View style={styles.group}>
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={localText('Язык', 'Language')}>
      {(['ru', 'en'] as const).map(code => {
        const selected = code === locale;
        return <Pressable key={code} testID={'language-' + code} accessibilityRole="radio"
          accessibilityState={{ checked: selected, disabled: busy }} disabled={busy}
          onPress={() => void change(code)} style={[styles.choice, selected && styles.selected]}>
          <AppText variant="label" align="center" style={selected && { color: t.colors.surface }}>{code === 'ru' ? 'Русский' : 'English'}</AppText>
        </Pressable>;
      })}
    </View>
    {failed && <AppText accessibilityRole="alert" tone="destructive">{localText('Не удалось сохранить язык. Попробуйте ещё раз.', 'Could not save your language. Try again.')}</AppText>}
  </View>;
}
const styles = StyleSheet.create({
  group: { gap: t.spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: t.colors.surfaceSecondary, padding: 4, borderRadius: 24 },
  choice: { flexGrow: 1, flexBasis: 105, minHeight: 44, justifyContent: 'center', padding: 6, borderRadius: 20 },
  selected: { backgroundColor: t.colors.text },
});
