import { Redirect } from 'expo-router';

// The root gate handles first runs, including direct links to this legacy route.
export default function OnboardingRoute() {
  return <Redirect href="/" />;
}
