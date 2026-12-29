import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator } from 'react-native';

import { createFirstRun, type SetupState } from '../../features/onboarding/model/firstRun';
import { getSetupMessages } from '../../features/onboarding/model/messages';
import { OnboardingScreen } from '../../features/onboarding/ui/OnboardingScreen';
import { createOnboardingRepository } from '../../infrastructure/onboarding/KeyValueOnboardingRepository';
import { appConfig } from '../../shared/config/app';
import { language } from '../../shared/i18n/locale';
import { tokens } from '../../shared/theme/tokens';
import { AppText } from '../../shared/ui/AppText';
import { Button } from '../../shared/ui/Button';
import { Screen } from '../../shared/ui/Screen';
import { nutritionService } from '../nutrition/nutrition';
import { profileService } from '../profile/profile';
import { waterService } from '../water/water';

const setup = createFirstRun(
  createOnboardingRepository(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real'),
  { profile: profileService, water: waterService, nutrition: nutritionService },
);

// Keep daily records and reward runtimes unmounted until first-run detection finishes.
export function FirstRunGate({ children }: PropsWithChildren) {
  const [state, setState] = useState<SetupState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const copy = getSetupMessages(appConfig.defaultLocale);
  useEffect(() => {
    let active = true;
    const system = Intl.DateTimeFormat().resolvedOptions().locale;
    void language.load(AsyncStorage, system)
      .then(() => setup.load(appConfig.defaultLocale))
      .then(value => { if (active) setState(value); });
    return () => { active = false; };
  }, [attempt]);

  const open = () => setState({ status: 'ready' });
  if (state?.status === 'ready') return <>{children}</>;
  if (state?.status === 'setup') {
    return <OnboardingScreen initial={state.draft} complete={setup.complete} onOpen={open} />;
  }
  return (
    <Screen contentContainerStyle={{ justifyContent: 'center', gap: tokens.spacing.lg }}>
      {!state ? <ActivityIndicator accessibilityLabel={copy.loading} color={tokens.colors.primaryText} /> : <>
        <AppText accessibilityRole="alert">{copy.readError}</AppText>
        <Button label={copy.retry} onPress={() => { setState(null); setAttempt(value => value + 1); }} />
        <Button label={copy.open} variant="ghost" onPress={open} />
      </>}
    </Screen>
  );
}
