import { router, Stack, useLocalSearchParams } from 'expo-router';
import { measurements, useMeasurements } from '../application/progress/measurements';
import { isMetric } from '../features/progress/model/measurements';
import { useMeasurementCopy } from '../features/progress/model/copy';
import { MeasurementForm } from '../features/progress/ui/MeasurementForm';
import { AppText } from '../shared/ui/AppText';
import { Button } from '../shared/ui/Button';
import { Screen } from '../shared/ui/Screen';

export default function MeasurementRoute() {
  const { copy } = useMeasurementCopy();
  const { metric, day } = useLocalSearchParams<{ metric?: string; day?: string }>();
  const { rows, today, error, retry } = useMeasurements();
  const initial = isMetric(metric) ? metric : 'weight';
  const editing = rows?.find(row => row.metric === initial && row.day === day);
  return <>
    <Stack.Screen options={{ title: day ? copy.edit : copy.add }} />
    {error || !rows || (day && !editing) ? <Screen>
      <AppText>{error ? copy.readError : !rows ? copy.loading : copy.conflict}</AppText>
      {error && <Button label={copy.retry} onPress={retry} />}
    </Screen> : <MeasurementForm initial={initial} rows={rows} today={today} editing={editing}
      change={measurements.change} close={() => router.canGoBack() ? router.back() : router.replace('/progress')} />}
  </>;
}
