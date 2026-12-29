import { workoutText } from '../model/workoutText';
import { currentLocale } from '../../../shared/i18n/locale';
import { useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Icon } from '../../../shared/ui/Icon';
import { IconButton } from '../../../shared/ui/IconButton';
import { exerciseGroups, type ExerciseGroup } from '../domain/exercise';
import { getExerciseMessages } from '../model/messages';
import { ExerciseArtwork } from './ExerciseArtwork';
export function WorkoutExercisePicker({ onAdd, onClose }: { onAdd: (ids: readonly string[]) => void; onClose: () => void }) {
  const [query, setQuery] = useState(''), [group, setGroup] = useState<ExerciseGroup>(), [selected, setSelected] = useState<readonly string[]>([]);
  const copy = getExerciseMessages(currentLocale());
  const submitted = useRef(false);
  const results = useMemo(() => exerciseCatalog.search({ text: query, group }), [query, group]);
  return <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']} testID="workout-exercise-picker">
      <View style={styles.content}>
        <View style={styles.header}><AppText variant="sectionTitle" style={styles.flex} maxFontSizeMultiplier={t.accessibility.headingTextScale}>{workoutText("Добавить упражнения")}</AppText><IconButton icon="close" variant="ghost" label={workoutText("Закрыть выбор упражнений")} onPress={onClose} testID="picker-close" /></View>
        <View style={styles.search}><Icon name="search" /><TextInput value={query} onChangeText={setQuery} placeholder={workoutText("Название упражнения")} placeholderTextColor={t.colors.textTertiary} accessibilityLabel={workoutText("Поиск упражнений")}
          autoCorrect={false} autoCapitalize="none" returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} maxLength={120} style={styles.input} maxFontSizeMultiplier={t.accessibility.controlTextScale} testID="picker-search" />
          {!!query && <IconButton icon="close" variant="ghost" label={workoutText("Очистить поиск")} onPress={() => setQuery('')} testID="picker-clear" />}</View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.groups} style={styles.strip}>
          {[undefined, ...exerciseGroups].map(value => <Pressable key={value ?? 'all'} onPress={() => { Keyboard.dismiss(); setGroup(value); }} accessibilityRole="button" accessibilityState={{ selected: group === value }}
            testID={`picker-group-${value ?? 'all'}`} style={({ pressed }) => [styles.chip, group === value && styles.selected, pressed && styles.pressed]}><AppText variant="label" tone={group === value ? 'primaryText' : 'textSecondary'} maxFontSizeMultiplier={t.accessibility.controlTextScale}>{value ? copy.groups[value] : workoutText("Все")}</AppText></Pressable>)}
        </ScrollView>
        <AppText variant="caption" tone="textSecondary" accessibilityLiveRegion="polite" style={styles.count}>{workoutText("Найдено:")} {results.length} {workoutText("· Выбрано:")} {selected.length}</AppText>
        <FlatList style={styles.list} data={results} keyExtractor={exercise => exercise.id} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.results} automaticallyAdjustKeyboardInsets
          ListEmptyComponent={<View style={styles.noResults}><AppText variant="cardTitle">{workoutText("Ничего не нашлось")}</AppText><AppText tone="textSecondary">{workoutText("Попробуйте другое название или группу мышц.")}</AppText><Button label={workoutText("Сбросить поиск")} variant="secondary" onPress={() => { setQuery(''); setGroup(undefined); }} /></View>}
          renderItem={({ item }) => { const checked = selected.includes(item.id); return <Pressable accessibilityRole="checkbox" accessibilityLabel={(item.content[currentLocale()] ?? item.content.ru).name} accessibilityState={{ checked }}
            onPress={() => { Keyboard.dismiss(); setSelected(current => current.includes(item.id) ? current.filter(id => id !== item.id) : [...current, item.id]); }}
            style={({ pressed }) => [styles.row, checked && styles.selected, pressed && styles.pressed]} testID={`picker-exercise-${item.id}`}>
            <ExerciseArtwork media={item.media} context="thumbnail" /><View style={styles.flex}><AppText maxFontSizeMultiplier={t.accessibility.bodyTextScale}>{(item.content[currentLocale()] ?? item.content.ru).name}</AppText><AppText variant="caption" tone="textSecondary">{item.catalogNumber}</AppText></View>
            <Icon name={checked ? 'check' : 'plus'} color={checked ? t.colors.primaryText : t.colors.textSecondary} />
          </Pressable>; }} />
        <Button label={selected.length ? workoutText("Добавить · $1", selected.length) : workoutText("Выберите упражнения")} disabled={!selected.length} onPress={() => { if (submitted.current) return; submitted.current = true; onAdd(selected); onClose(); }} testID="picker-add" />
      </View>
    </SafeAreaView>
  </Modal>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.colors.background }, content: { flex: 1, width: '100%', maxWidth: t.layout.contentMaxWidth, alignSelf: 'center', padding: t.spacing.lg, gap: t.spacing.md },
  header: { flexDirection: 'row', gap: t.spacing.sm, alignItems: 'center' }, flex: { flex: 1, minWidth: 0 },
  search: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.sm, backgroundColor: t.colors.surface, paddingLeft: t.spacing.lg, borderRadius: t.radii.control },
  input: { flex: 1, minWidth: t.size.touchTarget, minHeight: t.size.button, ...t.typography.body, color: t.colors.text }, strip: { flexGrow: 0, flexShrink: 0 }, groups: { gap: t.spacing.sm },
  chip: { minWidth: t.size.touchTarget, minHeight: t.size.touchTarget, justifyContent: 'center', paddingHorizontal: t.spacing.lg, paddingVertical: t.spacing.sm, backgroundColor: t.colors.surface, borderRadius: t.radii.pill },
  selected: { backgroundColor: t.colors.primarySubtle }, pressed: { opacity: t.opacity.pressed },
  count: { flexShrink: 0 }, list: { flex: 1 },
  results: { gap: t.spacing.sm, paddingBottom: t.spacing.lg }, row: { backgroundColor: t.colors.surface, borderRadius: t.radii.control, flexDirection: 'row', alignItems: 'center', gap: t.spacing.md, padding: t.spacing.md },
  noResults: { padding: t.spacing.lg, gap: t.spacing.lg },
});
