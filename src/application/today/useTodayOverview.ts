import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { WorkoutTemplate } from '../../features/workouts';
import { todayClock, todayWorkout } from '../../features/today/model/liveOverview';
import { activeWorkoutUI, workoutService } from '../workouts/workouts';

export function useTodayOverview() {
  const [now, setNow] = useState(() => new Date());
  const [templates, setTemplates] = useState<readonly WorkoutTemplate[]>([]);
  const [workoutState, setWorkoutState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const generation = useRef(0);
  const active = useSyncExternalStore(activeWorkoutUI.subscribe, activeWorkoutUI.getSnapshot);
  const refresh = useCallback(async () => {
    const token = ++generation.current;
    const result = await workoutService.listTemplates();
    if (token !== generation.current) return;
    setTemplates(result.ok ? result.value : []); setWorkoutState(result.ok ? 'ready' : 'unavailable');
  }, []);
  useFocusEffect(useCallback(() => {
    const update = () => { setNow(new Date()); void refresh(); };
    update();
    const unsubscribe = workoutService.subscribe(() => { void refresh(); });
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => { ++generation.current; unsubscribe(); foreground.remove(); clearInterval(timer); };
  }, [refresh]));
  useEffect(() => () => { ++generation.current; }, []);
  const activeSession = active.active.session?.status === 'inProgress' ? active.active.session : null;
  return { ...todayClock(now), workout: todayWorkout(activeSession, templates), workoutState: activeSession ? 'ready' as const : workoutState, hasActiveWorkout: !!activeSession };
}
