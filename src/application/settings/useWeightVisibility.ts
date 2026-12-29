import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';
import { createWeightVisibility } from '../../features/settings/model/visibility';

const preference = createWeightVisibility(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real');

export function useWeightVisibility() {
  const state = useSyncExternalStore(preference.subscribe, preference.getSnapshot, preference.getSnapshot);
  useEffect(() => { void preference.load(); }, []);
  return { ...state, save: preference.save, retry: preference.load };
}
