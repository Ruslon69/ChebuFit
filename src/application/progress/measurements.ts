import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { createMeasurementService } from '../../features/progress/application/MeasurementService';
import type { Reading } from '../../features/progress/model/measurements';
import { createMeasurementRepository } from '../../infrastructure/progress/KeyValueMeasurementRepository';
import { getLocalDateKey } from '../../shared/utils/localCalendar';
import { orangeWalletService } from '../rewards/orangeWallet';
import { useRewardFeedback } from '../rewards/RewardFeedbackProvider';
import { createWeightRecovery } from './weightRewards';

export const measurements = createMeasurementService(
  createMeasurementRepository(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real'),
);
const recover = createWeightRecovery(measurements, orangeWalletService);

export function MeasurementRuntime() {
  const { show } = useRewardFeedback();
  useEffect(() => {
    const deliver = () => { void recover(show); };
    const stop = measurements.subscribe(deliver);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') deliver(); });
    deliver();
    return () => { listener.remove(); stop(); };
  }, [show]);
  return null;
}

export function useMeasurements() {
  const [rows, setRows] = useState<readonly Reading[] | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [today, setToday] = useState(() => getLocalDateKey(new Date()));
  useFocusEffect(useCallback(() => {
    let active = true;
    const updateDay = () => setToday(getLocalDateKey(new Date()));
    const refresh = () => {
      updateDay();
      void measurements.read().then(state => {
        if (active) { setRows(state.readings); setError(false); }
      }, () => { if (active) { setRows(null); setError(true); } });
    };
    const stop = measurements.subscribe(refresh);
    const listener = AppState.addEventListener('change', next => { if (next === 'active') refresh(); });
    const timer = setInterval(updateDay, 30000);
    refresh();
    return () => { active = false; stop(); listener.remove(); clearInterval(timer); };
  }, [revision]));
  return { rows, today, error, retry: () => setRevision(n => n + 1) };
}
