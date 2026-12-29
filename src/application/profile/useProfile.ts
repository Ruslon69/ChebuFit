import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Profile } from '../../features/profile';
import type { SettingValue } from '../../features/profile/model/settings';
import { profileService } from './profile';

export function useProfile() {
  const [state, setState] = useState<SettingValue<Profile>>({ status: 'loading', value: null });
  const mounted = useRef(false), generation = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const result = await profileService.getProfile();
    if (!mounted.current || request !== generation.current) return;
    setState(result.ok ? { status: 'ready', value: result.value } : { status: 'error', value: null });
  }, []);
  useEffect(() => {
    mounted.current = true;
    const unsubscribe = profileService.subscribe(profile => {
      generation.current++;
      if (mounted.current) setState({ status: 'ready', value: profile });
    });
    const foreground = AppState.addEventListener('change', next => { if (next === 'active') void refresh(); });
    return () => { mounted.current = false; generation.current++; unsubscribe(); foreground.remove(); };
  }, [refresh]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  return { ...state, refresh };
}
