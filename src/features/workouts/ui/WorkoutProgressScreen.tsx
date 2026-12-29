import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { View } from 'react-native';
import { workoutService } from '../../../application/workouts/workouts';
import { exerciseCatalog } from '../../../application/workouts/exerciseCatalog';
import { AppText } from '../../../shared/ui/AppText';
import { Button } from '../../../shared/ui/Button';
import { Card } from '../../../shared/ui/Card';
import { Screen } from '../../../shared/ui/Screen';
import { createWorkoutHistoryController } from '../application/WorkoutHistoryController';
import type { ExerciseId, ExerciseTrackingType } from '../domain/exercise';
import { formatHistoryDate, historyChartData, historyChartMetrics, historyDisplayNumber, historyRoutes, trainingDashboard, type ChartMetric } from '../model/historyPresentation';
import { HistoryChoice, HistoryEmpty, HistoryError, HistoryLoading, HistoryPicker, HistoryStat, h, useHistoryCopy } from './HistoryUI';
import { WorkoutHistoryChart } from './WorkoutHistoryChart';

export function WorkoutProgressScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { copy, locale } = useHistoryCopy(), router = useRouter();
  const controller = useMemo(() => createWorkoutHistoryController(workoutService), []), state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [picker, setPicker] = useState(false), [tracking, setTracking] = useState<ExerciseTrackingType | null>(null), [metric, setMetric] = useState<ChartMetric | null>(null);
  useFocusEffect(useCallback(() => { void controller.load(); return workoutService.subscribe(() => { void controller.load(); }); }, [controller]));
  useEffect(() => () => controller.dispose(), [controller]);
  const dashboard = trainingDashboard(state.all, new Date());
  const exercises = Array.from(new Set(state.details.flatMap(s => s.exercises.filter(e => e.completedSets.length).map(e => e.exerciseId)))).map(id => ({ id, label: exerciseCatalog.getById(id)?.content[locale]?.name ?? exerciseCatalog.getById(id)?.content.ru.name ?? `${copy.missingExercise} · ${id}` })).sort((a, b) => a.label.localeCompare(b.label, locale));
  const groups = state.progress?.groups ?? [], group = groups.find(g => g.trackingType === tracking) ?? groups[0];
  const metrics: ChartMetric[] = group ? historyChartMetrics(group) : ['reps'];
  const selectedMetric = metric && metrics.includes(metric) ? metric : metrics[0];
  const metricLabel = { weight: copy.chartWeight, reps: copy.chartReps, duration: copy.chartDuration, distance: copy.chartDistance };
  const typeLabel = { weightReps: copy.weightReps, reps: copy.repsOnly, duration: copy.timed };
  const records = group?.personalRecords;
  return <>{!embedded && <Stack.Screen options={{ title: copy.progress }} />}<Screen scroll edges={embedded ? ['left', 'right'] : ['left', 'right', 'bottom']} contentContainerStyle={h.content} testID="workout-progress-screen">
    <View style={h.section}>{!embedded && <AppText variant="pageTitle">{copy.progressShort}</AppText>}<AppText tone="textSecondary">{copy.progressHint}</AppText></View>
    {state.phase === 'loading' ? <HistoryLoading /> : state.failure ? <HistoryError error={state.failure.error} path={state.failure.path} onRetry={() => void controller.load()} /> : !state.all.length ? <HistoryEmpty title={copy.emptyProgress} hint={copy.emptyProgressHint} /> : <>
      <Card><View style={h.section}><AppText variant="label" tone="primaryText">{copy.allTime}</AppText><View style={h.stats}><HistoryStat label={copy.completedWorkouts} value={String(dashboard.totalWorkouts)} /><HistoryStat label={copy.sets} value={String(dashboard.completedSets)} /><HistoryStat label={copy.activeDays} value={String(dashboard.activeLocalDays)} /></View></View></Card>
      <Card><View style={h.section}><AppText variant="cardTitle">{copy.frequency}</AppText><AppText variant="pageTitle">{new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(dashboard.workoutsPerWeek)} <AppText tone="textSecondary">{copy.perWeek}</AppText></AppText><AppText variant="caption" tone="textSecondary">{copy.last28} · {copy.completedWorkouts}: {dashboard.recentWorkouts}</AppText></View></Card>
      <View style={h.section}><AppText variant="sectionTitle">{copy.exercise}</AppText>{exercises.length ? <Button label={exercises.find(e => e.id === state.selectedExerciseId)?.label ?? copy.chooseExercise} variant="secondary" onPress={() => setPicker(true)} testID="progress-exercise-picker" /> : <AppText tone="textSecondary">{copy.noExercise}</AppText>}</View>
      {state.progressBusy ? <HistoryLoading /> : state.progressFailure ? <HistoryError error={state.progressFailure.error} path={state.progressFailure.path} onRetry={() => state.selectedExerciseId && void controller.selectExercise(state.selectedExerciseId)} /> : group && <>
        {groups.length > 1 && <View style={h.wrap}>{groups.map(g => <HistoryChoice key={g.trackingType} label={typeLabel[g.trackingType]} selected={group.trackingType === g.trackingType} onPress={() => { setTracking(g.trackingType); setMetric(null); }} testID={`progress-tracking-${g.trackingType}`} />)}</View>}
        <Card><View style={h.section} testID="progress-exercise-metrics"><AppText variant="caption" tone="primaryText">{typeLabel[group.trackingType]}</AppText>
          {group.trackingType === 'weightReps' && <View style={h.section}><AppText variant="bodySecondary" tone="textSecondary">{copy.latestWeight}</AppText><AppText variant="pageTitle">{group.lastRecordedWeight ? `${historyDisplayNumber(group.lastRecordedWeight.weightGrams, locale, 1000)} ${copy.kg}` : copy.unknown}</AppText>{group.lastRecordedWeight && <AppText variant="caption" tone="textSecondary">{formatHistoryDate(group.lastRecordedWeight.source.recordedAt ?? group.lastRecordedWeight.source.sessionStartedAt, locale)}</AppText>}</View>}
          <View style={h.stats}>
            <HistoryStat label={copy.completedSets} value={String(group.totalCompletedSets)} />
            {group.trackingType === 'weightReps' && <HistoryStat label={copy.maxWeight} value={group.maximumRecordedWeight === null ? '—' : `${historyDisplayNumber(group.maximumRecordedWeight, locale, 1000)} ${copy.kg}`} />}
            {group.trackingType !== 'duration' && <HistoryStat label={copy.maxReps} value={group.maximumRepetitions === null ? '—' : historyDisplayNumber(group.maximumRepetitions, locale)} />}
            {group.trackingType !== 'duration' && group.totalRepetitions !== null && <HistoryStat label={copy.totalReps} value={historyDisplayNumber(group.totalRepetitions, locale)} />}
            {group.trackingType === 'duration' && group.totalDurationMs !== null && <HistoryStat label={copy.totalDuration} value={`${historyDisplayNumber(group.totalDurationMs, locale, 1000)} ${copy.seconds}`} />}
            {group.trackingType === 'duration' && group.totalDistanceMm !== null && <HistoryStat label={copy.totalDistance} value={`${historyDisplayNumber(group.totalDistanceMm, locale, 1000)} ${copy.meters}`} />}
          </View>
        </View></Card>
        <Card><View style={h.section}><AppText variant="cardTitle">{copy.chart}</AppText><View style={h.wrap}>{metrics.map(m => <HistoryChoice key={m} label={metricLabel[m]} selected={m === selectedMetric} onPress={() => setMetric(m)} testID={`progress-metric-${m}`} />)}</View><WorkoutHistoryChart points={historyChartData(state.details, state.selectedExerciseId!, group.trackingType, selectedMetric)} metric={selectedMetric} /></View></Card>
        <Card><View style={h.section} testID="progress-records"><AppText variant="cardTitle">{copy.records}</AppText>
          {group.trackingType !== 'duration' && records?.highestRecordedWeight && <RecordLine label={copy.maxWeight} value={`${historyDisplayNumber(records.highestRecordedWeight.value, locale, 1000)} ${copy.kg}`} date={formatHistoryDate(records.highestRecordedWeight.firstAchieved.sessionStartedAt, locale)} />}
          {group.trackingType !== 'duration' && records?.highestRepetitions && <RecordLine label={copy.maxReps} value={`${historyDisplayNumber(records.highestRepetitions.value, locale)} ${copy.reps}`} date={formatHistoryDate(records.highestRepetitions.firstAchieved.sessionStartedAt, locale)} />}
          {group.trackingType !== 'duration' && records?.highestSetExternalLoadVolume && <><RecordLine label={copy.volumeRecord} value={`${historyDisplayNumber(records.highestSetExternalLoadVolume.value, locale, 1000)} ${copy.volumeUnit}`} date={formatHistoryDate(records.highestSetExternalLoadVolume.firstAchieved.sessionStartedAt, locale)} /><AppText variant="caption" tone="textSecondary">{copy.volumeHint}</AppText></>}
          {group.trackingType === 'duration' ? <AppText variant="bodySecondary" tone="textSecondary">{copy.timedRecordHint}</AppText> : !records?.highestRecordedWeight && !records?.highestRepetitions && !records?.highestSetExternalLoadVolume && <AppText tone="textSecondary">{copy.noRecords}</AppText>}
        </View></Card>
      </>}
    </>}
    <Button label={copy.history} variant="ghost" onPress={() => router.push(historyRoutes.list)} testID="progress-open-history" />
  </Screen>
  {picker && <HistoryPicker title={copy.chooseExercise} options={exercises} searchable selected={state.selectedExerciseId ?? undefined} onClose={() => setPicker(false)} onSelect={id => { setTracking(null); setMetric(null); void controller.selectExercise(id as ExerciseId); }} />}
  </>;
}
function RecordLine({ label, value, date }: { label: string; value: string; date: string }) { return <View style={h.section}><AppText variant="label">{label}</AppText><AppText variant="sectionTitle" tone="primaryText">{value}</AppText><AppText variant="caption" tone="textSecondary">{date}</AppText></View>; }
