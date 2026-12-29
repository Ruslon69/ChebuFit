import { useProfileSettings } from '../application/profile/useProfileSettings';
import { ProfileScreen } from '../features/profile/ui/ProfileScreen';

export default function ProfileRoute() {
  return <ProfileScreen {...useProfileSettings()} />;
}
