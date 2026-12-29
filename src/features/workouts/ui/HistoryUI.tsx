import { mascotAssets } from '../../../shared/assets/mascot';
import { useState } from 'react';
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocale } from '../../../shared/i18n/useMessages';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { IconButton } from '../../../shared/ui/IconButton';
import { getHistoryMessages } from '../model/historyMessages';
import { historyFailure, type HistoryFilters } from '../model/historyPresentation';

export function useHistoryCopy() { const locale = useLocale(); return { copy: getHistoryMessages(locale), locale }; }
export function HistoryLoading() { const { copy } = useHistoryCopy(); return <ActivityIndicator color={t.colors.primaryText} accessibilityLabel={copy.loading} testID="history-loading" />; }
export function HistoryError({ error, path, onRetry }: { error: string; path?: string; onRetry?: () => void }) {
  const { copy } = useHistoryCopy();
  return <Card><View style={h.section} testID="history-error"><AppText tone="destructive" accessibilityLiveRegion="polite">{historyFailure(error, copy, path)}</AppText>{onRetry && error !== 'writeUncertain' && <Button label={copy.retry} variant="secondary" onPress={onRetry} testID="history-retry" />}</View></Card>;
}
export function HistoryEmpty({ title, hint, onReset }: { title: string; hint: string; onReset?: () => void }) {
  const { copy } = useHistoryCopy();
  return <Card><View style={h.empty} testID="history-empty"><Image source={mascotAssets.progress} accessible={false} resizeMode="contain" style={{ width: 118, height: 114, alignSelf: 'center' }} /><AppText variant="sectionTitle" align="center">{title}</AppText><AppText tone="textSecondary" align="center">{hint}</AppText>{onReset && <Button label={copy.reset} variant="secondary" onPress={onReset} testID="history-empty-reset" />}</View></Card>;
}
export function HistoryStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return <View style={h.stat}><AppText variant="sectionTitle">{value}</AppText><AppText variant="caption" tone="textSecondary">{label}</AppText>{hint && <AppText variant="caption" tone="textTertiary">{hint}</AppText>}</View>;
}
export function HistoryChoice({ label, selected, onPress, testID }: { label: string; selected?: boolean; onPress: () => void; testID?: string }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { Keyboard.dismiss(); onPress(); }} testID={testID} style={({ pressed }) => [h.choice, selected && h.selected, pressed && h.pressed]}><AppText variant="label" tone={selected ? 'primaryText' : 'textSecondary'}>{label}</AppText></Pressable>;
}
export type HistoryOption = { id: string; label: string };
export function HistoryPicker({ title, options, selected, onSelect, onClose, searchable = false }: { title: string; options: readonly HistoryOption[]; selected?: string; onSelect: (id: string) => void; onClose: () => void; searchable?: boolean }) {
  const { copy } = useHistoryCopy(), [search, setSearch] = useState('');
  return <HistorySheet title={title} onClose={onClose} testID="history-picker">
    {searchable && <TextInput value={search} onChangeText={setSearch} placeholder={copy.search} accessibilityLabel={copy.search} style={h.input} placeholderTextColor={t.colors.textTertiary} returnKeyType="search" onSubmitEditing={Keyboard.dismiss} maxLength={120} testID="history-picker-search" />}
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={h.section}>
      {options.filter(o => o.label.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())).map(option => <Pressable key={option.id} accessibilityRole="radio" accessibilityState={{ checked: option.id === selected }} onPress={() => { Keyboard.dismiss(); onSelect(option.id); onClose(); }} style={[h.option, option.id === selected && h.selected]} testID={`history-option-${option.id || 'all'}`}><AppText style={h.flex}>{option.label}</AppText>{option.id === selected && <Icon name="check" color={t.colors.primaryText} />}</Pressable>)}
    </ScrollView>
  </HistorySheet>;
}
export function HistorySheet({ title, children, onClose, testID }: React.PropsWithChildren<{ title: string; onClose: () => void; testID?: string }>) {
  const insets = useSafeAreaInsets(), { copy } = useHistoryCopy();
  return <Modal transparent animationType="fade" onRequestClose={onClose}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><View style={[h.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}>
    <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => { Keyboard.dismiss(); onClose(); }} />
    <View accessibilityViewIsModal style={h.sheet} testID={testID}><View style={h.row}><AppText variant="sectionTitle" style={h.flex}>{title}</AppText><IconButton icon="close" variant="ghost" label={copy.close} onPress={() => { Keyboard.dismiss(); onClose(); }} testID="history-sheet-close" /></View>{children}</View>
  </View></KeyboardAvoidingView></Modal>;
}
export function HistoryDateFilter({ initial, onApply, onClose }: { initial: HistoryFilters; onApply: (value: HistoryFilters) => Promise<boolean>; onClose: () => void }) {
  const { copy } = useHistoryCopy(), [draft, setDraft] = useState(initial), [invalid, setInvalid] = useState(false), [busy, setBusy] = useState(false);
  return <HistorySheet title={copy.filters} onClose={onClose} testID="history-date-sheet"><ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets={false} contentContainerStyle={h.section}>
    <AppText variant="bodySecondary" tone="textSecondary">{copy.localDates}</AppText>
    {(['from', 'to'] as const).map(key => <View key={key} style={h.section}><AppText variant="label">{copy[key]}</AppText><TextInput value={draft[key]} onChangeText={value => { setDraft({ ...draft, [key]: value }); setInvalid(false); }} placeholder={copy.dateHint} placeholderTextColor={t.colors.textTertiary} accessibilityLabel={`${copy[key]}, ${copy.dateHint}`} style={h.input} keyboardType="numbers-and-punctuation" maxLength={10} testID={`history-date-${key}`} /></View>)}
    {invalid && <AppText tone="destructive" accessibilityLiveRegion="polite" testID="history-date-error">{copy.invalidDate}</AppText>}
    <Button label={copy.apply} loading={busy} testID="history-date-apply" onPress={() => { Keyboard.dismiss(); setBusy(true); void onApply(draft).then(ok => { if (!ok) setInvalid(true); else onClose(); }).finally(() => setBusy(false)); }} />
    <Button label={copy.reset} variant="ghost" disabled={busy} onPress={() => setDraft({ ...draft, from: '', to: '' })} testID="history-date-reset" />
  </ScrollView></HistorySheet>;
}
export const h = StyleSheet.create({
  content: { gap: t.spacing.xl, paddingTop: t.spacing.md }, section: { gap: t.spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }, flex: { flex: 1, minWidth: 0 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.lg }, stat: { flexGrow: 1, flexBasis: 80, gap: t.spacing.xs },
  empty: { paddingVertical: t.spacing.xxl, gap: t.spacing.lg }, emblem: { width: 64, height: 64, borderRadius: 24, backgroundColor: t.colors.primarySubtle, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  choice: { minHeight: 44, minWidth: 44, maxWidth: '100%', paddingVertical: t.spacing.md, paddingHorizontal: t.spacing.lg, justifyContent: 'center', borderRadius: t.radii.control, backgroundColor: t.colors.surfaceSecondary },
  selected: { backgroundColor: t.colors.primarySubtle }, pressed: { opacity: t.opacity.pressed },
  option: { minHeight: 48, padding: t.spacing.md, borderRadius: t.radii.control, flexDirection: 'row', gap: t.spacing.sm, alignItems: 'center' },
  overlay: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: t.spacing.lg, backgroundColor: t.colors.scrim },
  sheet: { width: '100%', maxWidth: 640, alignSelf: 'center', flexShrink: 1, maxHeight: '90%', padding: t.spacing.lg, borderRadius: t.radii.card, gap: t.spacing.md, backgroundColor: t.colors.surface },
  input: { ...t.typography.body, minHeight: 52, padding: t.spacing.md, borderRadius: t.radii.control, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.background, color: t.colors.text },
});
