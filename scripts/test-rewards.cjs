// Compile with the existing TypeScript dependency, then use Node's built-in runner.
const { mkdirSync, mkdtempSync, rmSync } = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const ts = require('typescript');

const project = path.resolve(__dirname, '..');
const artifacts = path.join(project, '.artifacts', 'tests');
mkdirSync(artifacts, { recursive: true });
const output = mkdtempSync(path.join(artifacts, 'domain-'));
try {
  const program = ts.createProgram([
    path.join(project, 'src/features/rewards/index.ts'),
    path.join(project, 'src/application/workouts/exerciseCatalog.ts'),
    path.join(project, 'src/features/workouts/index.ts'),
    path.join(project, 'src/features/workouts/application/WorkoutBuilderController.ts'),
    path.join(project, 'src/features/workouts/application/WorkoutTemplateListController.ts'),
    path.join(project, 'src/features/workouts/application/ActiveWorkoutUIController.ts'),
    path.join(project, 'src/features/workouts/application/ActiveWorkoutRuntime.ts'),
    path.join(project, 'src/features/workouts/model/exercisePresentation.ts'),
    path.join(project, 'src/features/workouts/model/exerciseMedia.ts'),
    path.join(project, 'src/features/workouts/model/workoutBuilderLayout.ts'),
    path.join(project, 'src/shared/assets/exercises.ts'),
    path.join(project, 'src/infrastructure/workouts/KeyValueWorkoutRepository.ts'),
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
    const testFiles = process.argv.includes('--active-workout-ui') ? ['active-workout-ui.test.cjs'] : process.argv.includes('--active-workout') ? ['active-workout.test.cjs'] : process.argv.includes('--workout-builder') ? ['workout-builder.test.cjs'] : process.argv.includes('--workouts') ? ['workouts.test.cjs'] : process.argv.includes('--exercises') ? ['exercise-catalog.test.cjs'] : process.argv.includes('--personal-foods') ? ['personal-foods.test.cjs'] : process.argv.includes('--scanner') ? ['barcode-scanner.test.cjs'] : process.argv.includes('--off') ? ['open-food-facts.test.cjs'] : process.argv.includes('--food-catalog') ? ['food-catalog.test.cjs'] : process.argv.includes('--nutrition-ui') ? ['nutrition-ui.test.cjs'] : process.argv.includes('--nutrition') ? ['nutrition.test.cjs'] : process.argv.includes('--hydration') ? ['water.test.cjs'] : process.argv.includes('--feedback') ? ['reward-feedback.test.cjs'] : process.argv.includes('--water') ? ['water-rewards.test.cjs'] : process.argv.includes('--wallet') ? ['wallet.test.cjs'] : ['rewards.test.cjs'];
    const result = spawnSync(process.execPath, ['--test', ...testFiles.map(file => path.join(project, 'tests', file))], {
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
