import Constants from 'expo-constants';
import { router, Stack } from 'expo-router';
import { Share } from 'react-native';
import { expo } from '../../app.json';
import { useWeightVisibility } from '../application/settings/useWeightVisibility';
import { useSettingsCopy } from '../features/settings/model/messages';
import { formatVersion } from '../features/settings/model/version';
import { SettingsScreen } from '../features/settings/ui/SettingsScreen';

export default function SettingsRoute() {
  const copy = useSettingsCopy();
  const weight = useWeightVisibility();
  const version = formatVersion(expo.version, Constants.platform?.ios?.buildNumber);
  return <>
    <Stack.Screen options={{ title: copy.title }} />
    <SettingsScreen weight={weight} version={version} onProfile={() => router.push('/profile')}
      onShare={async text => { await Share.share({ message: `${expo.name} ${version}\n\n${text}` }); }} />
  </>;
}
