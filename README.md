# ChebuFit

Expo SDK 58, React Native, and TypeScript app for iOS and Android.
Nutrition, water, personal foods, exercise browsing, workout programs, active
workouts, history and workout analytics persist locally. Today shows the saved
profile name, current local date, nutrition and water totals, and a saved or active
workout. Quick Add connects food, barcode, water and workout flows. The Progress tab
opens workout analytics. Profile edits the display name and daily water and
nutrition goals. Onboarding completion, body-weight tracking and cloud sync remain
future work. See [project status](./docs/PROJECT_STATUS.md) for current boundaries and
validation. See
[ARCHITECTURE.md](./ARCHITECTURE.md) for source organization and dependency rules.
The warm light-theme primitives and usage rules are documented in
[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md). During development, long-press Today's
profile control to open the internal design-system showcase; it is not a tab.

## Development

Use Node.js 24 and npm. Install the locked dependencies with `npm ci`.

- `npm start`: start the Expo development server.
- `npm run ios`: start Expo and open an iOS Simulator.
- `npm run android`: start Expo and open an Android emulator.
- `npm run typecheck`: validate TypeScript without generating files.
- `npm run test:profile`: validate profile persistence and goal updates.
- `npm run test:water-rewards`: validate the water-goal reward workflow and aggregation.
- `npm run test:workout-rewards`: validate completion grants, shared caps and durable recovery after interruption.
- `npm run test:wallet`: validate local wallet persistence and application operations.
- `npm run test:rewards`: run the pure orange-rewards domain tests with Node's built-in runner.
- `node scripts/simulate-orange-economy.cjs`: verify the approved economy and projections.
- `npx expo install --check`: check dependency compatibility with the Expo SDK.

Navigation uses Expo Router. On a fresh checkout, start Expo once to generate its
ignored route types before running the TypeScript check. The development UI uses
Russian labels: Сегодня, Питание, Тренировки, Прогресс. `/onboarding` is a separate
placeholder flow; real onboarding/authentication gating will be added later.

Simulator and emulator commands require the corresponding platform tools and a
compatible Expo Go installation. Native builds require additional native setup.

## Configuration

The display name is `ChebuFit` and the Expo slug is `chebufit`.
`com.chebufit.app` is a placeholder for both native application identifiers;
confirm ownership and final identifiers before configuring signing or releases.

Environment files, credentials, dependencies, and generated native projects are
excluded from Git. The orange wallet persists locally with AsyncStorage; development
uses an explicit 248 demo seed, while real mode starts at zero. No backend,
authentication, or watchOS target is configured.
