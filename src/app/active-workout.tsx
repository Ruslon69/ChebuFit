import { Stack } from 'expo-router';
import { ActiveWorkoutScreen } from '../features/workouts/ui/ActiveWorkoutScreen';
export default function ActiveWorkoutRoute() {
  return <><Stack.Screen options={{ title: 'Тренировка' }} /><ActiveWorkoutScreen /></>;
}
