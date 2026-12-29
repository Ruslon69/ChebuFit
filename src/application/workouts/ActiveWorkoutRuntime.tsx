import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { useRewardFeedback } from '../rewards/RewardFeedbackProvider';
import { activeWorkoutRuntime, workoutCompletionRewards } from './workouts';
const WorkoutClock = createContext(new Date().toISOString());
export function ActiveWorkoutRuntime({ children }: PropsWithChildren) {
  const { show } = useRewardFeedback();
  useEffect(() => workoutCompletionRewards.subscribeNotices(show), [show]);
  const now = useSyncExternalStore(activeWorkoutRuntime.subscribe, activeWorkoutRuntime.getSnapshot);
  useEffect(() => {
    activeWorkoutRuntime.start(AppState.currentState === 'active');
    void workoutCompletionRewards.recover();
    const sub = AppState.addEventListener('change', state => {
      activeWorkoutRuntime.setForeground(state === 'active');
      if (state === 'active') void workoutCompletionRewards.recover();
    });
    return () => { sub.remove(); activeWorkoutRuntime.stop(); };
  }, []);
  return <WorkoutClock.Provider value={now}>{children}</WorkoutClock.Provider>;
}
export const useWorkoutClock = () => useContext(WorkoutClock);
