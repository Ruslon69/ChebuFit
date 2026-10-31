import { createContext, useContext, useEffect, useSyncExternalStore, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';
import { activeWorkoutRuntime } from './workouts';
const WorkoutClock = createContext(new Date().toISOString());
export function ActiveWorkoutRuntime({ children }: PropsWithChildren) {
  const now = useSyncExternalStore(activeWorkoutRuntime.subscribe, activeWorkoutRuntime.getSnapshot);
  useEffect(() => { activeWorkoutRuntime.start(AppState.currentState === 'active'); const sub = AppState.addEventListener('change', state => activeWorkoutRuntime.setForeground(state === 'active')); return () => { sub.remove(); activeWorkoutRuntime.stop(); }; }, []);
  return <WorkoutClock.Provider value={now}>{children}</WorkoutClock.Provider>;
}
export const useWorkoutClock = () => useContext(WorkoutClock);
