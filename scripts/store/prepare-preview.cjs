// Run once inside a separate, prebuilt SSD copy. Never add a store mode to the actual app.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = fs.realpathSync(process.cwd());
assert.match(root, /^\/Volumes\/ChebuFitS9-[a-zA-Z0-9]+\/app$/);
assert.equal(require(path.join(root, 'app.json')).expo.ios.bundleIdentifier, 'com.chebufit.storepreview.s9');
const file = name => path.join(root, 'src', name);
const patch = (name, transform) => {
  const target = file(name);
  assert.equal(fs.realpathSync(target), target);
  const src = fs.readFileSync(target, 'utf8');
  const next = transform(src);
  assert.notEqual(src, next, name);
  fs.writeFileSync(target, next);
};
fs.copyFileSync(path.join(__dirname, 'fixtures.js'), file('storeFixtures.js'), fs.constants.COPYFILE_EXCL);
patch('app/_layout.tsx', source => `
import { useEffect, useState } from 'react';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { tokens } from '../shared/theme/tokens';
import { useMessages } from '../shared/i18n/useMessages';
import { language } from '../shared/i18n/locale';
import { locale, scene } from '../storeFixtures';
export const unstable_settings = { anchor: '(tabs)' };
export default function RootLayout() {
  const messages = useMessages();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    language.load({ getItem: async () => locale }, locale).then(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!ready) return;
    const destinations = { food: '/nutrition', library: '/exercises', timer: '/active-workout',
      progress: '/progress?section=body' };
    if (destinations[scene]) {
      const handle = setTimeout(() => router.navigate(destinations[scene]), 200);
      return () => clearTimeout(handle);
    }
  }, [ready]);
  return ready ? <><StatusBar style="dark" />
    ${source.slice(source.indexOf('<Stack\n'), source.indexOf('</Stack>') + 8)}
  </> : null;
}`);
patch('app/(tabs)/index.tsx', () => `
import { TodayScreen } from '../../features/today/ui/TodayScreen';
import { overview } from '../../storeFixtures';
const noop = () => {};
export default function TodayRoute() {
  return <TodayScreen model={overview} onAddWater={noop} onRemoveWater={noop} onOpenNutrition={noop}
    onOpenSettings={noop} onOpenProfile={noop} onOpenProgress={noop} onOpenWorkouts={noop} />;
}`);
patch('application/nutrition/useNutritionDiary.ts', () => `
import { view } from '../../storeFixtures';
export const useNutritionDiary = () => ({ state: { status: 'ready', view } });`);
patch('app/(tabs)/progress.tsx', src => src.replace(
  "import { useMeasurements } from '../../application/progress/measurements';",
  "import { measurements } from '../../storeFixtures';"
).replace('const model = useMeasurements();', 'const model = measurements;'));
patch('application/workouts/ActiveWorkoutRuntime.tsx', src => src.replace(
  'const WorkoutClock = createContext(new Date().toISOString());',
  "import { now } from '../../storeFixtures';\nconst WorkoutClock = createContext(now);"
));
patch('application/workouts/workouts.ts', src => {
  assert(src.includes('export const activeWorkoutUI ='));
  return "import { readWorkout } from '../../storeFixtures';\n" +
    src.replace('export const activeWorkoutUI =', 'const originalUI =')
      .replace(/\bactiveWorkoutUI\b/g, 'originalUI') +
    '\nexport const activeWorkoutUI = { ...originalUI, getSnapshot: readWorkout };\n';
});
