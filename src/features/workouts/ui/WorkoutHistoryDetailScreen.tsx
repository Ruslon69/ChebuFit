import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { uuid } from 'expo';
import { ScrollView, Switch, View } from 'react-native';
import { activeWorkoutUI, workoutService } from '../../../application/workouts/workouts';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { tokens as t } from '../../../shared/theme/tokens';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Screen } from '../../../shared/ui/Screen';
import { createWorkoutHistoryRepeatController } from '../application/WorkoutHistoryController';
import { failure, success } from '../domain/workout';
import type { WorkoutHistoryDetails } from '../domain/workoutHistory';
import { formatHistoryDate, historyDuration, historyName, historyDisplayNumber, historySetRows } from '../model/historyPresentation';
import { ExerciseArtwork } from './ExerciseArtwork';
import { HistoryError, HistoryLoading, HistorySheet, HistoryStat, h, useHistoryCopy } from './HistoryUI';

export function WorkoutHistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), sessionId = typeof id === 'string' ? id : '';
  const { copy, locale } = useHistoryCopy(), router = useRouter();
  const [detail, setDetail] = useState<WorkoutHistoryDetails | null>(null), [error, setError] = useState<{ error: string; path?: string } | null>(null), [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState(false), [nameTruncated, setNameTruncated] = useState(false);
  const [confirm, setConfirm] = useState(false), [targets, setTargets] = useState(true), [refresh, setRefresh] = useState(0);
  const repeat = useMemo(() => createWorkoutHistoryRepeatController(workoutService, sessionId, { nextId: () => uuid.v4(), canStart: () => {
    const active = activeWorkoutUI.getSnapshot();
    if (active.active.blocked) return failure('writeUncertain');
    if (activeWorkoutUI.hasUnsavedInputs() || active.actionBusy || active.active.busy || active.active.pendingAction || active.phase !== 'ready') return failure('conflict', 'unsavedValues');
    if (active.active.session?.status === 'inProgress') return failure('conflict', 'activeSession');
    return success(undefined);
  } }), [sessionId]);
  const repeatState = useSyncExternalStore(repeat.subscribe, repeat.getSnapshot);
  useFocusEffect(useCallback(() => {
    let live = true; setLoading(true); setError(null); setDetail(null);
    void workoutService.getWorkoutHistoryDetails(sessionId).then(result => { if (!live) return; setLoading(false); if (result.ok) setDetail(result.value); else setError(result); }).catch(() => { if (live) { setLoading(false); setError({ error: 'storageUnavailable' }); } });
    return () => { live = false; };
  }, [sessionId, refresh]));
  const openActive = async () => {
    const result = await activeWorkoutUI.recover(true);
    if (result.ok && result.value?.status === 'inProgress') { setConfirm(false); router.push('/active-workout'); }
    else if (!result.ok) { setConfirm(false); setError(result); }
  };
  return <><Stack.Screen options={{ title: copy.details }} /><Screen scroll edges={['left', 'right', 'bottom']} contentContainerStyle={h.content} testID="workout-history-detail-screen">
    {loading ? <HistoryLoading /> : error ? <HistoryError error={error.error} path={error.path} onRetry={() => setRefresh(n => n + 1)} /> : detail && <>
      <View style={h.section}><AppText variant="label" tone="primaryText">{detail.status === 'completed' ? copy.completed : copy.cancelled} · {formatHistoryDate(detail.startedAt, locale)}</AppText><AppText variant="pageTitle" numberOfLines={3} onTextLayout={event => setNameTruncated(event.nativeEvent.lines.length >= 3)} testID="history-detail-name">{historyName(detail, copy)}</AppText>{nameTruncated && <Button label={copy.showFullName} variant="ghost" onPress={() => setFullName(true)} testID="history-show-full-name" />}<AppText variant="caption" tone="textSecondary">{copy.readOnly}</AppText></View>
      <Card><View style={h.stats}><HistoryStat label={copy.duration} value={historyDuration(detail.durationMs, locale)} /><HistoryStat label={copy.exercises} value={String(detail.performedExerciseCount)} /><HistoryStat label={copy.sets} value={String(detail.completedSetCount)} /></View></Card>
      {detail.templateId && !detail.templateAvailable && <AppText variant="caption" tone="textSecondary">{copy.deletedTemplate}</AppText>}
      {detail.status === 'completed' && <Button label={copy.repeat} variant="secondary" disabled={repeatState.blocked || repeatState.busy} onPress={() => setConfirm(true)} testID="history-repeat" />}
      {repeatState.failure && <><HistoryError error={repeatState.failure.error} path={repeatState.failure.path} />{repeatState.failure.error === 'conflict' && <Button label={copy.continue} variant="secondary" onPress={() => router.push('/active-workout')} testID="history-open-active" />}</>}
      {repeatState.session && <Button label={copy.continue} onPress={() => void openActive()} testID="history-repeat-open" />}
      <AppText variant="sectionTitle">{copy.exercises}</AppText>
      {detail.exercises.map(row => {
        const current = exerciseCatalog.getById(row.exerciseId), rows = historySetRows(row, locale);
        return <Card key={row.id}><View style={h.section} testID={`history-detail-exercise-${row.id}`}>
          <View style={h.row}><ExerciseArtwork media={current?.media} context="thumbnail" /><View style={h.flex}><AppText variant="cardTitle">{current?.content[locale]?.name ?? row.currentCatalogName ?? `${copy.missingExercise} · ${row.exerciseId}`}</AppText><AppText variant="caption" tone="textTertiary">{row.catalogAvailable ? copy.currentName : row.exerciseId}</AppText></View></View>
          {row.catalogTrackingChanged && <AppText variant="caption" tone="textSecondary">{copy.changedTracking}</AppText>}
          {row.notes && <AppText variant="bodySecondary" tone="textSecondary">{row.notes}</AppText>}
          {!rows.length && <AppText tone="textSecondary">{copy.noSets}</AppText>}
          {rows.map(set => <View key={set.id} style={[h.row, { paddingVertical: t.spacing.sm }]} testID={`history-detail-set-${set.id}`}><AppText variant="caption" tone="textSecondary" style={{ minWidth: 64 }}>{copy.set} {set.order + 1}{set.extra ? ` · ${copy.extra}` : ''}</AppText><AppText variant="label" tone={set.status === 'completed' ? 'text' : 'textSecondary'} style={h.flex}>{set.text}</AppText></View>)}
          {row.skippedSets === null && <AppText variant="caption" tone="textTertiary">{copy.skipsUnknown}</AppText>}
        </View></Card>;
      })}
      {detail.externalLoadVolume.gramRepetitions !== null && <Card><View style={h.section}><AppText variant="label">{copy.volumeTotal}</AppText><AppText variant="sectionTitle">{historyDisplayNumber(detail.externalLoadVolume.gramRepetitions, locale, 1000)} {copy.volumeUnit}</AppText><AppText variant="caption" tone="textSecondary">{copy.volumeHint}</AppText></View></Card>}
    </>}
  </Screen>
  {fullName && detail && <HistorySheet title={copy.fullName} onClose={() => setFullName(false)} testID="history-full-name"><ScrollView><AppText selectable>{historyName(detail, copy)}</AppText></ScrollView></HistorySheet>}
  {confirm && <HistorySheet title={copy.repeatTitle} onClose={() => { if (!repeatState.busy) setConfirm(false); }} testID="history-repeat-confirmation"><View style={h.section}>
    <AppText tone="textSecondary">{copy.repeatHint}</AppText><View style={[h.row, { minHeight: t.size.touchTarget }]}><AppText style={h.flex}>{copy.reuse}</AppText><Switch value={targets} hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }} disabled={repeatState.busy || !!repeatState.failure} onValueChange={setTargets} accessibilityLabel={copy.reuse} trackColor={{ true: t.colors.primary }} testID="history-repeat-targets" /></View><AppText variant="caption" tone="textSecondary">{copy.reuseHint}</AppText>
    {repeatState.failure && <HistoryError error={repeatState.failure.error} path={repeatState.failure.path} />}
    <Button label={copy.start} loading={repeatState.busy} disabled={repeatState.blocked} onPress={() => { void repeat.start(targets, true).then(async result => { if (result.ok) await openActive(); else setConfirm(false); }); }} testID="history-repeat-start" />
    <Button label={copy.cancel} variant="ghost" disabled={repeatState.busy} onPress={() => setConfirm(false)} testID="history-repeat-cancel" />
  </View></HistorySheet>}
  </>;
}
