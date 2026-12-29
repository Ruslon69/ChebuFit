import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMeasurements } from '../../application/progress/measurements';
import { useMeasurementCopy } from '../../features/progress/model/copy';
import { Choice } from '../../features/progress/ui/MeasurementControls';
import { ProgressScreen } from '../../features/progress/ui/ProgressScreen';
import { WorkoutProgressScreen } from '../../features/workouts/ui';
import { tokens } from '../../shared/theme/tokens';

function BodyProgress() {
  const model = useMeasurements();
  return <ProgressScreen {...model} onEntry={(metric, day) => router.push({
    pathname: '/measurement', params: day ? { metric, day } : { metric },
  })} />;
}

export default function ProgressRoute() {
  const { copy } = useMeasurementCopy();
  const { section } = useLocalSearchParams<{ section?: string }>();
  const body = section === 'body';
  return <>
    <View style={styles.tabs}>
      <Choice label={copy.training} selected={!body} onPress={() => router.setParams({ section: 'training' })} />
      <Choice label={copy.body} selected={body} onPress={() => router.setParams({ section: 'body' })} />
    </View>
    {body ? <BodyProgress /> : <WorkoutProgressScreen embedded />}
  </>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: tokens.spacing.page,
    width: '100%', maxWidth: tokens.layout.contentMaxWidth, alignSelf: 'center' },
});
