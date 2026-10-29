import { Stack, useLocalSearchParams } from 'expo-router';
import { WorkoutBuilderScreen } from '../features/workouts/ui/WorkoutBuilderScreen';
export default function WorkoutBuilderRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <><Stack.Screen options={{ title: id ? 'Редактирование' : 'Новая тренировка' }} /><WorkoutBuilderScreen key={String(id ?? 'new')} id={id} /></>;
}
