import { workoutText } from '../features/workouts/model/workoutText';
import { WorkoutCompletionFeedback } from '../application/workouts/WorkoutCompletionFeedback';
import { Stack } from 'expo-router';
import { ActiveWorkoutScreen } from '../features/workouts/ui/ActiveWorkoutScreen';
export default function ActiveWorkoutRoute() {
  return <><Stack.Screen options={{ title: workoutText("Тренировка") }} /><ActiveWorkoutScreen completionFeedback={<WorkoutCompletionFeedback />} /></>;
}
