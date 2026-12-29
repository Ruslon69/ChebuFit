import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { workoutService } from '../../../application/workouts/workouts';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Icon } from '../../../shared/ui/Icon';
import { Screen } from '../../../shared/ui/Screen';
import { createWorkoutHistoryController } from '../application/WorkoutHistoryController';
import { emptyHistoryFilters, formatHistoryDate, historyDuration, historyName, historyRoutes, localHistoryQuery } from '../model/historyPresentation';
import type { ExerciseId } from '../domain/exercise';
import { HistoryChoice, HistoryDateFilter, HistoryEmpty, HistoryError, HistoryLoading, HistoryPicker, HistoryStat, h, useHistoryCopy } from './HistoryUI';

export function WorkoutHistoryScreen() {
  const { copy, locale } = useHistoryCopy(), router = useRouter();
  const controller = useMemo(() => createWorkoutHistoryController(workoutService, false), []), state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [sheet, setSheet] = useState<'date' | 'exercise' | 'template' | null>(null);
  useFocusEffect(useCallback(() => { void controller.load(); return workoutService.subscribe(() => { void controller.load(); }); }, [controller]));
  useEffect(() => () => controller.dispose(), [controller]);
  const exercises = Array.from(new Set(state.details.flatMap(s => s.exercises.map(e => e.exerciseId)))).map(id => ({ id, label: exerciseCatalog.getById(id)?.content[locale]?.name ?? exerciseCatalog.getById(id)?.content.ru.name ?? `${copy.missingExercise} · ${id}` })).sort((a, b) => a.label.localeCompare(b.label, locale));
  const templates = Array.from(new Map(state.all.filter(s => s.templateId).map(s => [s.templateId!, { id: s.templateId!, label: s.templateAvailable ? s.currentTemplateName ?? s.templateId! : `${copy.deletedTemplate} · ${s.name ?? s.templateId}` }])).values());
  const filtered = !!(state.filters.from || state.filters.to || state.filters.exerciseId || state.filters.templateId);
  const header = <View style={h.section}>
    <AppText variant="pageTitle">{copy.historyShort}</AppText><AppText tone="textSecondary">{copy.historyHint}</AppText>
    <Button label={copy.progress} variant="secondary" onPress={() => router.push(historyRoutes.progress)} testID="history-open-progress" />
    <View style={h.wrap}>
      <HistoryChoice label={state.filters.order === 'newestFirst' ? copy.newest : copy.oldest} onPress={() => void controller.load({ ...state.filters, order: state.filters.order === 'newestFirst' ? 'oldestFirst' : 'newestFirst' })} testID="history-sort" />
      <HistoryChoice label={copy.filters + (state.filters.from || state.filters.to ? ' · ●' : '')} selected={!!(state.filters.from || state.filters.to)} onPress={() => setSheet('date')} testID="history-filter-date" />
      <HistoryChoice label={state.filters.exerciseId ? exercises.find(e => e.id === state.filters.exerciseId)?.label ?? copy.exercise : copy.exercise} selected={!!state.filters.exerciseId} onPress={() => setSheet('exercise')} testID="history-filter-exercise" />
      <HistoryChoice label={state.filters.templateId ? templates.find(t => t.id === state.filters.templateId)?.label ?? copy.template : copy.template} selected={!!state.filters.templateId} onPress={() => setSheet('template')} testID="history-filter-template" />
    </View>
    {(state.filters.from || state.filters.to) && <AppText variant="caption" tone="textSecondary">{state.filters.from || '…'} — {state.filters.to || '…'}</AppText>}
    {filtered && <Button label={copy.reset} variant="ghost" onPress={() => void controller.load(emptyHistoryFilters)} testID="history-reset" />}
  </View>;
  return <><Stack.Screen options={{ title: copy.history }} /><Screen edges={['left', 'right', 'bottom']} contentContainerStyle={[h.content, styles.screen]} testID="workout-history-screen">
    <FlatList data={state.phase === 'ready' ? state.history : []} keyExtractor={item => item.id} contentContainerStyle={styles.list} ListHeaderComponent={header} keyboardShouldPersistTaps="handled"
      ListEmptyComponent={state.phase === 'loading' ? <HistoryLoading /> : state.failure ? <HistoryError error={state.failure.error} path={state.failure.path} onRetry={() => void controller.load()} /> : <HistoryEmpty title={filtered ? copy.noMatches : copy.empty} hint={filtered ? copy.noMatchesHint : copy.emptyHint} onReset={filtered ? () => void controller.load(emptyHistoryFilters) : undefined} />}
      renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => router.push(historyRoutes.detail(item.id))} testID={`history-workout-${item.id}`} style={({ pressed }) => pressed && h.pressed}>
        <Card><View style={h.section}><View style={h.row}><View style={h.flex}><AppText variant="caption" tone="primaryText">{formatHistoryDate(item.startedAt, locale)}</AppText><AppText variant="cardTitle">{historyName(item, copy)}</AppText></View><Icon name="chevron" size="small" /></View>
          <View style={h.stats}><HistoryStat label={copy.duration} value={historyDuration(item.durationMs, locale)} /><HistoryStat label={copy.exercises} value={String(item.performedExerciseCount)} /><HistoryStat label={copy.sets} value={String(item.completedSetCount)} /></View>
        </View></Card>
      </Pressable>} />
  </Screen>
  {sheet === 'date' && <HistoryDateFilter initial={state.filters} onClose={() => setSheet(null)} onApply={async value => { if (!localHistoryQuery(value).ok) return false; void controller.load(value); return true; }} />}
  {sheet === 'exercise' && <HistoryPicker title={copy.exercise} searchable options={[{ id: '', label: copy.allExercises }, ...exercises]} selected={state.filters.exerciseId ?? ''} onClose={() => setSheet(null)} onSelect={id => void controller.load({ ...state.filters, exerciseId: id as ExerciseId || undefined })} />}
  {sheet === 'template' && <HistoryPicker title={copy.template} options={[{ id: '', label: copy.allTemplates }, ...templates]} selected={state.filters.templateId ?? ''} onClose={() => setSheet(null)} onSelect={id => void controller.load({ ...state.filters, templateId: id || undefined })} />}
  </>;
}
const styles = StyleSheet.create({ screen: { paddingBottom: 0 }, list: { gap: t.spacing.lg, paddingBottom: t.spacing.xxl } });
