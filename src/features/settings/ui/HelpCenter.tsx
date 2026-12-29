import { useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import publication from '../../../shared/config/publication.json';
import { useLocale } from '../../../shared/i18n/useMessages';
import { localText } from '../../../shared/i18n/locale';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { MascotBanner } from '../../../shared/ui/MascotBanner';
import { Screen } from '../../../shared/ui/Screen';
import help from '../model/help.json';

type Page = 'support' | 'privacy';
export function HelpCenter() {
  const locale = useLocale();
  const pages = help[locale];
  const [page, setPage] = useState<Page | null>(null);
  const [failed, setFailed] = useState(false);
  const close = () => { setPage(null); setFailed(false); };
  const doc = page && pages[page];
  const url: string | null = page === 'privacy' ? publication.privacyURL : publication.supportURL;
  const email: string | null = publication.supportEmail;
  return <>
    <Card padding="compact">
      {(['support', 'privacy'] as const).map(key =>
        <Pressable key={key} accessibilityRole="button" testID={'settings-' + key}
          onPress={() => setPage(key)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <AppText variant="cardTitle" style={styles.grow}>{pages[key].title}</AppText>
          <Icon name="chevron" size="small" />
        </Pressable>)}
    </Card>
    {doc && <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.bar}>
          <AppText variant="label" tone="primaryText">ChebuFit</AppText>
          <Button label={localText('Закрыть', 'Close')} variant="ghost" onPress={close} testID="help-close" />
        </View>
        <Screen scroll edges={['left', 'right', 'bottom']} contentContainerStyle={styles.body} testID={'help-' + page}>
          <MascotBanner pose={page === 'privacy' ? 'profile' : 'tip'} title={doc.title} subtitle={doc.intro} />
          {doc.items.map(([title, text]) => <View key={title} style={styles.block}>
            <AppText variant="cardTitle" accessibilityRole="header">{title}</AppText>
            <AppText selectable>{text}</AppText>
          </View>)}
          {email && <AppText selectable>{email}</AppText>}
          {url && <Button variant="secondary" label={localText('Открыть на сайте', 'Open website')}
            onPress={() => void Linking.openURL(url).catch(() => setFailed(true))} />}
          {failed && <AppText accessibilityRole="alert" tone="destructive">{localText('Не удалось открыть сайт.', 'Could not open website.')}</AppText>}
          {page === 'privacy' && <AppText variant="caption" tone="textSecondary">{localText('Обновлено', 'Updated')} · {publication.policyDate}</AppText>}
        </Screen>
      </View>
    </Modal>}
  </>;
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: t.colors.background },
  row: { flexDirection: 'row', gap: t.spacing.md, minHeight: 52, alignItems: 'center', paddingHorizontal: t.spacing.sm },
  grow: { flex: 1 },
  pressed: { opacity: t.opacity.pressed },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap',
    paddingHorizontal: t.spacing.page, paddingTop: t.spacing.md },
  body: { gap: t.spacing.xxl },
  block: { gap: t.spacing.sm },
});
