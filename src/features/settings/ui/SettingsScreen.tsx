import { LanguagePicker } from '../../../shared/i18n/LanguagePicker';
import { localText } from '../../../shared/i18n/locale';
import { MascotBanner } from '../../../shared/ui/MascotBanner';
import { HelpCenter } from './HelpCenter';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, type ScrollViewInstance, StyleSheet, Switch, TextInput, useWindowDimensions, View } from 'react-native';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { Screen } from '../../../shared/ui/Screen';
import { useSettingsCopy } from '../model/messages';
import type { createWeightVisibility } from '../model/visibility';

type Preference = ReturnType<typeof createWeightVisibility>;
type Props = {
  weight: ReturnType<Preference['getSnapshot']> & { save: Preference['save']; retry: Preference['load'] };
  onProfile: () => void;
  onShare: (text: string) => Promise<void>;
  version: string;
};

export function SettingsScreen({ weight, onProfile, onShare, version }: Props) {
  const copy = useSettingsCopy();
  const { fontScale } = useWindowDimensions();
  const large = fontScale > 1.3;
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // The cards above the field disappear on focus. Discard their previous scroll offset.
  useEffect(() => {
    if (!editing) return;
    const showInput = () => scroll.current?.scrollTo({ y: 0, animated: false });
    showInput();
    const listener = Keyboard.addListener('keyboardDidShow', showInput);
    return () => listener.remove();
  }, [editing]);
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  async function share() {
    if (!message.trim() || sharing) return;
    Keyboard.dismiss();
    setSharing(true);
    setFailed(false);
    try { await onShare(message.trim()); }
    catch { setFailed(true); }
    finally { setSharing(false); }
  }
  return (
    <Screen scroll scrollRef={scroll} keyboardAware edges={['left', 'right', 'bottom']}
      contentContainerStyle={[styles.page, editing && styles.editing]} testID="settings">
      {!editing && <>
        <MascotBanner pose="profile" title={localText('Мой ChebuFit', 'My ChebuFit')} subtitle={localText('Язык, цели и помощь', 'Language, goals and help')} />
        <LanguagePicker />
        <Pressable accessibilityRole="button" accessibilityLabel={copy.profile} accessibilityHint={copy.goals}
          testID="settings-profile" onPress={onProfile} style={({ pressed }) => pressed && styles.pressed}>
          <Card style={styles.row}>
            {!large && <View style={styles.symbol}><Icon name="profile" color={t.colors.primaryText} /></View>}
            <View style={styles.grow}>
              <AppText variant="cardTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{copy.profile}</AppText>
              <AppText variant="bodySecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale} tone="textSecondary">{copy.goals}</AppText>
            </View>
            <Icon name="chevron" size="small" />
          </Card>
        </Pressable>
        <Card style={styles.group}>
          <AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{copy.today}</AppText>
          {weight.status === 'readError' ? <>
            <AppText accessibilityRole="alert" tone="destructive">{copy.readError}</AppText>
            <Button label={copy.retry} variant="secondary" onPress={weight.retry} />
          </> : weight.status === 'reading' || weight.status === 'idle' ?
            <ActivityIndicator color={t.colors.primaryText} accessibilityLabel={copy.loading} /> :
            <View style={styles.row}>
              <AppText variant="body" maxFontSizeMultiplier={t.accessibility.controlTextScale} style={styles.grow} accessible={false}>{copy.weight}</AppText>
              <Switch testID="settings-show-weight" value={weight.visible} onValueChange={weight.save} hitSlop={t.spacing.sm}
                disabled={weight.status === 'writing'} accessibilityLabel={copy.weight} accessibilityHint={copy.hint}
                trackColor={{ true: t.colors.primary }} />
            </View>}
          {weight.status === 'writeError' && <AppText accessibilityRole="alert" tone="destructive">{copy.writeError}</AppText>}
          <AppText variant="bodySecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale} tone="textSecondary">{copy.hint}</AppText>
        </Card>
        <HelpCenter />
      </>}
      <Card style={styles.group} padding={editing ? 'compact' : 'standard'}>
        <View style={[styles.row, styles.feedbackHeader]}>
          {!(editing && large) && <AppText variant="sectionTitle" maxFontSizeMultiplier={t.accessibility.headingTextScale}>{copy.feedback}</AppText>}
          {editing && <Button maxFontSizeMultiplier={t.accessibility.controlTextScale} label={copy.done} variant="ghost" onPress={Keyboard.dismiss} />}
        </View>
        <TextInput testID="settings-feedback" multiline maxFontSizeMultiplier={t.accessibility.bodyTextScale} value={message} editable={!sharing} maxLength={1500}
          accessibilityLabel={copy.feedback} placeholder={copy.placeholder} placeholderTextColor={t.colors.textSecondary}
          style={styles.input} onFocus={() => setEditing(true)} onBlur={() => setEditing(false)}
          onChangeText={value => { setMessage(value); setFailed(false); }} />
        <AppText variant="bodySecondary" maxFontSizeMultiplier={t.accessibility.bodyTextScale} tone="textSecondary">{copy.shareHint}</AppText>
        {failed && <AppText accessibilityRole="alert" tone="destructive">{copy.shareError}</AppText>}
        <Button maxFontSizeMultiplier={t.accessibility.controlTextScale} label={copy.share} disabled={!message.trim()} loading={sharing} onPress={share}
          testID="settings-share" variant="secondary" />
      </Card>
      <AppText variant="caption" tone="textSecondary" align="center">{copy.version} {version}</AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: t.spacing.lg },
  editing: { paddingTop: t.spacing.xs },
  group: { gap: t.spacing.md },
  feedbackHeader: { flexWrap: 'wrap', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, minHeight: t.size.touchTarget },
  grow: { flex: 1, minWidth: 0, gap: t.spacing.xs },
  symbol: { backgroundColor: t.colors.primarySubtle, borderRadius: t.radii.pill, padding: t.spacing.sm },
  pressed: { opacity: t.opacity.pressed },
  input: { ...t.typography.body, minHeight: 100, maxHeight: 180, textAlignVertical: 'top',
    color: t.colors.text, backgroundColor: t.colors.surfaceSecondary, borderRadius: t.radii.control, padding: t.spacing.md },
});
