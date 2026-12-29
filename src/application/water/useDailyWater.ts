import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { DailyWaterRecord } from '../../features/water';
import { waterDisplayForDay, waterDisplayResult, type WaterDisplay } from '../../features/water/model/dailyWater';
import { getLocalDateKey } from '../../shared/utils/localCalendar';
import { waterService } from './water';

const today = () => getLocalDateKey(new Date());

export function useDailyWater() {
  const [state, setState] = useState<WaterDisplay | null>(null);
  const mounted = useRef(false);
  const accept = useCallback((next: DailyWaterRecord) => {
    if (mounted.current) setState(current => waterDisplayResult(current, today(), next.localDate, next));
  }, []);
  const run = useCallback(async (operation: 'read' | 'add' | 'remove', amountMl = 0) => {
    const day = today();
    setState(current => waterDisplayForDay(current, day));
    // Successful reads and writes are published in order by WaterService.
    const result = await (operation === 'read' ? waterService.getDay(day)
      : operation === 'add' ? waterService.addWater(amountMl, day) : waterService.removeWater(amountMl, day));
    if (!result.ok && mounted.current) {
      setState(current => waterDisplayResult(current, today(), day, operation === 'read' ? 'read' : 'write'));
      if (__DEV__) console.warn('[Water]', operation, result.error);
    }
  }, []);
  const refresh = useCallback(() => run('read'), [run]);
  useEffect(() => {
    mounted.current = true;
    let observedDay = today();
    const midnight = setInterval(() => {
      const day = today();
      if (day !== observedDay) { observedDay = day; void refresh(); }
    }, 30000);
    const unsubscribe = waterService.subscribe(accept);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { mounted.current = false; unsubscribe(); foreground.remove(); clearInterval(midnight); };
  }, [accept, refresh]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const addWater = useCallback((ml: number) => run('add', ml), [run]);
  const removeWater = useCallback((ml: number) => run('remove', ml), [run]);
  const { record, issue } = waterDisplayForDay(state, today());
  return { record, issue, addWater, removeWater, refresh };
}
