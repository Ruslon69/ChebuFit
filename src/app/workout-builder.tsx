import { workoutText } from '../features/workouts/model/workoutText';
import { Stack, useLocalSearchParams } from 'expo-router';
import { WorkoutBuilderScreen } from '../features/workouts/ui/WorkoutBuilderScreen';
export default function WorkoutBuilderRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <><Stack.Screen options={{ title: id ? workoutText("Редактирование") : workoutText("Новая тренировка") }} /><WorkoutBuilderScreen key={String(id ?? 'new')} id={id} /></>;
}
