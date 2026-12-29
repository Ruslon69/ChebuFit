import { WorkoutCompletionFeedback } from '../../application/workouts/WorkoutCompletionFeedback';
import { WorkoutsScreen } from '../../features/workouts/ui/WorkoutsScreen';

export default function WorkoutsRoute() { return <WorkoutsScreen completionFeedback={<WorkoutCompletionFeedback />} />; }
