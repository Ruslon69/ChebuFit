// Compile with the existing TypeScript dependency, then use Node's built-in runner.
const { mkdirSync, mkdtempSync, readdirSync, rmSync } = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');

const project = path.resolve(__dirname, '..');
const artifacts = path.join(project, '.artifacts', 'tests');
mkdirSync(artifacts, { recursive: true });
const output = mkdtempSync(path.join(artifacts, 'domain-'));
try {
  const program = ts.createProgram([
    path.join(project, 'src/shared/theme/tokens.ts'),
    path.join(project, 'src/features/settings/model/visibility.ts'),
    path.join(project, 'src/features/settings/model/version.ts'),
    path.join(project, 'src/application/progress/weightRewards.ts'),
    path.join(project, 'src/features/progress/model/measurements.ts'),
    path.join(project, 'src/infrastructure/progress/KeyValueMeasurementRepository.ts'),
    path.join(project, 'src/features/onboarding/model/firstRun.ts'),
    path.join(project, 'src/infrastructure/onboarding/KeyValueOnboardingRepository.ts'),
    path.join(project, 'src/features/rewards/index.ts'),
    path.join(project, 'src/features/profile/index.ts'),
    path.join(project, 'src/features/profile/model/settings.ts'),
    path.join(project, 'src/application/profile/saveWaterGoal.ts'),
    path.join(project, 'src/infrastructure/profile/KeyValueProfileRepository.ts'),
    path.join(project, 'src/application/workouts/WorkoutCompletionRewards.ts'),
    path.join(project, 'src/features/today/model/liveOverview.ts'),
    path.join(project, 'src/application/quick-add/routes.ts'),
    path.join(project, 'src/application/workouts/exerciseCatalog.ts'),
    path.join(project, 'src/features/workouts/index.ts'),
    path.join(project, 'src/features/workouts/application/WorkoutBuilderController.ts'),
    path.join(project, 'src/features/workouts/application/WorkoutTemplateListController.ts'),
    path.join(project, 'src/features/workouts/application/ActiveWorkoutUIController.ts'),
    path.join(project, 'src/features/workouts/application/WorkoutHistoryController.ts'),
    path.join(project, 'src/features/workouts/application/ActiveWorkoutRuntime.ts'),
    path.join(project, 'src/features/workouts/model/exercisePresentation.ts'),
    path.join(project, 'src/features/workouts/model/exerciseMedia.ts'),
    path.join(project, 'src/features/workouts/model/workoutBuilderLayout.ts'),
    path.join(project, 'src/shared/assets/exercises.ts'),
    path.join(project, 'src/infrastructure/workouts/KeyValueWorkoutRepository.ts'),
    path.join(project, 'src/infrastructure/workouts/KeyValueWorkoutDraftRepository.ts'),
    path.join(project, 'src/features/personal-foods/application/PersonalFoodService.ts'),
    path.join(project, 'src/features/personal-foods/model/form.ts'),
    path.join(project, 'src/infrastructure/personal-foods/KeyValuePersonalFoodRepository.ts'),
    path.join(project, 'src/features/food-catalog/application/PersonalFirstFoodCatalog.ts'),
    path.join(project, 'src/infrastructure/rewards/KeyValueOrangeWalletRepository.ts'),
    path.join(project, 'src/application/rewards/waterGoalRewards.ts'),
    path.join(project, 'src/application/rewards/localRewardContext.ts'),
    path.join(project, 'src/features/nutrition/index.ts'),
    path.join(project, 'src/features/food-catalog/application/FoodSearchController.ts'),
    path.join(project, 'src/features/food-catalog/application/BarcodeLookupController.ts'),
    path.join(project, 'src/features/food-catalog/model/scannerPresentation.ts'),
    path.join(project, 'src/infrastructure/food-catalog/DevelopmentFoodCatalog.ts'),
    path.join(project, 'src/infrastructure/food-catalog/OpenFoodFactsProvider.ts'),
    path.join(project, 'src/infrastructure/food-catalog/KeyValueRecentFoodsRepository.ts'),
    path.join(project, 'src/application/nutrition/addCatalogFood.ts'),
    path.join(project, 'src/features/food-catalog/model/messages.ts'),
    path.join(project, 'src/features/nutrition/model/diaryPresentation.ts'),
    path.join(project, 'src/features/nutrition/model/messages.ts'),
    path.join(project, 'src/infrastructure/nutrition/KeyValueNutritionRepository.ts'),
    path.join(project, 'src/features/water/index.ts'),
    path.join(project, 'src/features/water/model/dailyWater.ts'),
    path.join(project, 'src/infrastructure/water/KeyValueWaterRepository.ts'),
    path.join(project, 'src/features/rewards/model/rewardMessages.ts'),
    path.join(project, 'src/features/today/model/messages.ts'),
  ], {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    strict: true, skipLibCheck: true, noEmitOnError: true,
    types: [], rootDir: path.join(project, 'src'), outDir: output,
  });
  const emitted = program.emit();
  const diagnostics = [...ts.getPreEmitDiagnostics(program), ...emitted.diagnostics];
  if (diagnostics.length) {
    console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: name => name, getCurrentDirectory: () => project,
      getNewLine: () => '\n',
    }));
    process.exitCode = 1;
  } else {
    const suites = {
      '--rewards': ['rewards.test.cjs'],
      '--measurements': ['measurements.test.cjs'],
      '--profile': ['profile.test.cjs', 'onboarding.test.cjs'],
      '--workout-rewards': ['workout-rewards.test.cjs'],
      '--workout-history-ui': ['workout-history-ui.test.cjs'],
      '--workout-history': ['workout-history.test.cjs'],
      '--active-workout-ui': ['active-workout-ui.test.cjs', 'workout-drafts.test.cjs'],
      '--active-workout': ['active-workout.test.cjs'],
      '--workout-builder': ['workout-builder.test.cjs'],
      '--workouts': ['workouts.test.cjs'],
      '--exercises': ['exercise-catalog.test.cjs'],
      '--personal-foods': ['personal-foods.test.cjs'],
      '--scanner': ['barcode-scanner.test.cjs', 'scanner-navigation.test.cjs'],
      '--off': ['open-food-facts.test.cjs'],
      '--food-catalog': ['food-catalog.test.cjs'],
      '--nutrition-ui': ['nutrition-ui.test.cjs'],
      '--nutrition': ['nutrition.test.cjs'],
      '--hydration': ['water.test.cjs'],
      '--feedback': ['reward-feedback.test.cjs'],
      '--water': ['water-rewards.test.cjs'],
      '--wallet': ['wallet.test.cjs'],
      '--diary': ['diary-integration.test.cjs'],
    };
    const flag = process.argv[2] ?? '--rewards';
    const testFiles = flag === '--all'
      ? readdirSync(path.join(project, 'tests')).filter(file => !file.startsWith('.') && file.endsWith('.test.cjs')).sort()
      : suites[flag];
    if (!testFiles?.length) throw new Error('Unknown or empty test suite: ' + flag);
    const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...testFiles.map(file => path.join(project, 'tests', file))], {
      stdio: 'inherit', env: {
        ...process.env, CHEBUFIT_REWARDS_BUILD: path.join(output, 'features/rewards'),
        CHEBUFIT_BUILD: output,
        CHEBUFIT_WALLET_ADAPTER_BUILD: path.join(output, 'infrastructure/rewards/KeyValueOrangeWalletRepository.js'),
      },
    });
    if (result.error) console.error(result.error);
    process.exitCode = result.status ?? 1;
  }
} finally {
  rmSync(output, { recursive: true, force: true });
}
