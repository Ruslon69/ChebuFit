const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.CHEBUFIT_BUILD, name));
const { createFirstRun } = load('features/onboarding/model/firstRun');
const { createOnboardingRepository } = load('infrastructure/onboarding/KeyValueOnboardingRepository');
const { createProfileService } = load('features/profile');
const { createNutritionService } = load('features/nutrition');
const { createWaterService } = load('features/water');
const { createOrangeWalletService } = load('features/rewards');
const workouts = load('features/workouts');
const { exerciseCatalog } = load('application/workouts/exerciseCatalog');
const { createFoodAddOperation } = load('application/nutrition/addCatalogFood');
const { createPersonalFoodService } = load('features/personal-foods/application/PersonalFoodService');
const { createPersonalFirstFoodCatalog, resolvePersonalCatalogFood } = load('features/food-catalog/application/PersonalFirstFoodCatalog');
const { createBarcodeLookupController } = load('features/food-catalog/application/BarcodeLookupController');
const { personalFoodFromScan } = load('features/food-catalog/model/scannerPresentation');
const { createFoodEntryRewardRecovery } = load('application/rewards/foodEntryRewards');
const { createWaterGoalRewardRecovery } = load('application/rewards/waterGoalRewards');
const { createWorkoutCompletionRewards } = load('application/workouts/WorkoutCompletionRewards');
const { getLocalDateKey } = load('shared/utils/localCalendar');

const ok = result => {
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.value;
};
const day = '2026-12-24', tomorrow = '2026-12-25';
const meals = ['breakfast', 'dinner'];
const yogurt = {
  name: 'Йогурт с ягодами', barcode: '5012345678900',
  nutrients: { energyCentiKcal: 9000, proteinMg: 5000, fatMg: 2000, carbsMg: 13000 },
};

let instance = 0;
function device({ records = {}, remote } = {}) {
  const values = new Map(Object.entries(records).map(([key, value]) => [key, JSON.stringify(value)]));
  let time = new Date(day + 'T12:00:00'), id = 0, failWallet = false;
  const clock = { now: () => time.toISOString(), nextId: () => 'item-' + ++id };
  const storage = {
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    async setItem(key, value) {
      if (failWallet && key === '@chebufit/orange-wallet/real') throw Error('wallet unavailable');
      values.set(key, value);
    },
    async removeItem(key) { values.delete(key); },
  };

  function start() {
    // Drop in-process queues on restart while keeping the same serialized storage keys.
    const scope = ++instance;
    function repo(folder, entity) {
      const name = 'KeyValue' + entity + 'Repository';
      const adapter = load('infrastructure/' + folder + '/' + name)['create' + name](storage, 'real');
      return { ...adapter, identity: scope + '/' + adapter.identity };
    }
    const profile = createProfileService(repo('profile', 'Profile'));
    const nutrition = createNutritionService(repo('nutrition', 'Nutrition'), clock);
    const water = createWaterService(repo('water', 'Water'), clock);
    const wallet = createOrangeWalletService(repo('rewards', 'OrangeWallet'), clock);
    const recents = repo('food-catalog', 'RecentFoods');
    const personal = createPersonalFoodService(repo('personal-foods', 'PersonalFood'), clock);
    const catalog = createPersonalFirstFoodCatalog(remote ?? {
      getByBarcode: async () => ({ ok: false, error: 'network' }),
    }, personal);
    const api = workouts.createWorkoutService(repo('workouts', 'Workout'), exerciseCatalog, clock);
    const controller = workouts.createActiveWorkoutController(api, clock);
    const workoutRewards = createWorkoutCompletionRewards(wallet, api);
    const recoverFood = createFoodEntryRewardRecovery(nutrition, wallet);
    const recoverWater = createWaterGoalRewardRecovery(water, wallet);
    const setup = createFirstRun(createOnboardingRepository(storage, 'real'), { profile, water, nutrition });
    return {
      setup, profile, nutrition, water, api, controller, personal, catalog,
      async bank() { return ok(await wallet.loadWallet()); },
      async select(meal, barcode = yogurt.barcode) {
        const scan = createBarcodeLookupController(catalog, { date: getLocalDateKey(time), meal });
        await scan.submit(barcode, 'camera', 'ean13');
        const selection = scan.getSnapshot();
        assert.equal(selection.status, 'found');
        const operation = createFoodAddOperation({
          nutrition, wallet, recents, resolveFood: item => resolvePersonalCatalogFood(item, personal),
        });
        return quantityGrams => operation.submit({
          food: selection.food, quantityGrams, localDate: selection.context.date, meal: selection.context.meal,
          rewardContext: { localDay: getLocalDateKey(time), occurredAt: clock.now() },
        });
      },
      async add(meal, quantityGrams, barcode) {
        const confirm = await this.select(meal, barcode);
        return ok(await confirm(quantityGrams));
      },
      async recover() {
        const [foodOk, waterOk] = await Promise.all([
          recoverFood(() => {}), recoverWater(() => {}), workoutRewards.recover(),
        ]);
        return foodOk && waterOk && !workoutRewards.getSnapshot().failed.length &&
          !workoutRewards.getSnapshot().recoveryFailed;
      },
    };
  }
  return {
    start, clock,
    rawSnapshot: () => Object.fromEntries(values),
    advance(seconds) { time = new Date(time.getTime() + seconds * 1000); },
    blockWallet(value) { failWallet = value; },
  };
}

test('skipping setup in a clean real diary leaves no demo entries or rewards after restart', async () => {
  const phone = device();
  const app = phone.start();
  assert.equal((await app.setup.load('ru')).status, 'setup');
  ok(await app.setup.complete());
  assert.deepEqual(phone.rawSnapshot(), { '@chebufit/onboarding/real': 'done-v1' });
  async function checkEmpty(opened) {
    assert.equal((await opened.setup.load('ru')).status, 'ready');
    assert.equal(await opened.recover(), true);
    assert.equal(ok(await opened.water.getDay(day)).consumedMl, 0);
    assert.deepEqual(ok(await opened.nutrition.getDay(day)).diary.entries, []);
    assert.deepEqual(ok(await opened.api.listWorkoutHistory()), []);
    assert.equal(ok(await opened.controller.restore()), null);
    const bank = await opened.bank();
    assert.equal(bank.balance, 0);
    assert.deepEqual(bank.state.ledger, []);
    assert.deepEqual(bank.state.seed, { kind: 'none', amount: 0 });
  }
  // Reading today initializes empty daily records. Reopening must preserve them.
  await checkEmpty(app);
  const initialized = phone.rawSnapshot();
  assert.equal(JSON.parse(initialized['@chebufit/water/real']).demoSeed, null);
  assert.equal(JSON.parse(initialized['@chebufit/nutrition/real']).developmentSeed, null);
  await checkEmpty(phone.start());
  assert.deepEqual(phone.rawSnapshot(), initialized);
});

// Generated using the actual repositories at 6ea7dbb with synthetic data.
// Keep these old records independent of today's serializers.
test('upgrade reads a pre-onboarding diary without reseeding and preserves active sets on the next write', async () => {
  const { records } = require('./fixtures/diary-6ea7dbb.json');
  const phone = device({ records });
  const beforeUpgrade = phone.rawSnapshot();
  const app = phone.start();
  const previous = '2026-10-29';
  assert.equal((await app.setup.load('ru')).status, 'ready');
  assert.equal(await app.recover(), true);
  const view = ok(await app.nutrition.getDay(previous));
  assert.equal(view.targets.energyCentiKcal, 210000);
  assert.equal(view.summary.totals.energyCentiKcal, 13500);
  assert.equal(view.plan, undefined);
  assert.equal(ok(await app.water.getDay(previous)).consumedMl, 750);
  assert.equal(ok(await app.water.getDefaultGoal()), 2125);
  assert.equal((await app.bank()).balance, 2);
  const session = ok(await app.controller.restore());
  assert.equal(session.id, 'old-session');
  assert.equal(session.exercises[0].sets[0].reps, 12);
  assert.deepEqual(phone.rawSnapshot(), beforeUpgrade);

  ok(await app.nutrition.setPlannedMeals(meals));
  ok(await app.water.addWater(250, day));
  ok(await app.controller.dispatch({ type: 'complete' }));
  const fresh = phone.start();
  assert.equal(await fresh.recover(), true);
  assert.deepEqual(ok(await fresh.nutrition.getDay(previous)).diary, view.diary);
  assert.deepEqual(ok(await fresh.nutrition.getDay(day)).plan.missing, meals);
  assert.equal(ok(await fresh.water.getDay(previous)).consumedMl, 750);
  assert.equal(ok(await fresh.water.getDay(day)).goalMl, 2125);
  assert.equal(ok(await fresh.water.getDay(day)).consumedMl, 250);
  const history = ok(await fresh.api.listWorkoutHistory());
  assert.equal(history.length, 1);
  assert.equal(history[0].id, session.id);
  const completed = ok(await fresh.api.loadSession(history[0].id));
  assert.equal(completed.exercises[0].sets[0].reps, 12);
  const bank = await fresh.bank();
  assert.equal(bank.state.ledger[0].grant.eventId, 'legacy-breakfast');
  assert.equal(bank.state.ledger.filter(entry => entry.grant.eventType === 'workoutCompleted').length, 1);
  const again = phone.start();
  assert.equal(await again.recover(), true);
  assert.deepEqual(await again.bank(), bank);
});

test('offline lookup after upgrade uses the local catalog and can add a missing barcode without a second request', async () => {
  const { createOpenFoodFactsProvider } = load('infrastructure/food-catalog/OpenFoodFactsProvider');
  const { records } = require('./fixtures/diary-6ea7dbb.json');
  let requests = 0;
  const remote = createOpenFoodFactsProvider({
    userAgent: 'ChebuFit QA', languages: ['ru'], countryCode: 'nl',
    fetch: async () => { requests++; throw new TypeError('Network request failed'); },
  });
  const phone = device({ records, remote });
  const app = phone.start();
  await app.add('breakfast', 100, '2000000000008');
  assert.equal(requests, 0);
  const context = { date: day, meal: 'dinner' };
  const scan = createBarcodeLookupController(app.catalog, context);
  await scan.submit(yogurt.barcode, 'manual');
  assert.equal(scan.getSnapshot().error, 'network');
  const draft = personalFoodFromScan(scan.getSnapshot(), context);
  assert.deepEqual(draft, { ...context, barcode: yogurt.barcode });
  ok(await app.personal.create({ ...yogurt, barcode: draft.barcode }));
  await phone.start().add(draft.meal, 150, draft.barcode);
  const result = ok(await phone.start().nutrition.getDay(day));
  assert.deepEqual(result.diary.entries.map(entry => entry.meal), ['breakfast', 'dinner']);
  assert.equal(result.summary.totals.energyCentiKcal, 22500);
  assert.equal(requests, 1);
});

async function setup(phone) {
  const app = phone.start();
  assert.equal((await app.setup.load('ru')).status, 'setup');
  ok(await app.setup.complete({ name: 'Анна', water: '2,125', energy: '2100', protein: '100', fat: '60', carbs: '250' }));
  ok(await app.nutrition.setPlannedMeals(meals));
  const context = { date: day, meal: 'breakfast' };
  const scanner = createBarcodeLookupController(app.catalog, context);
  await scanner.submit(yogurt.barcode, 'manual');
  assert.equal(scanner.getSnapshot().error, 'network');
  const draft = personalFoodFromScan(scanner.getSnapshot(), context);
  assert.deepEqual(draft, { ...context, barcode: yogurt.barcode });
  ok(await app.personal.create({ ...yogurt, barcode: draft.barcode }));
  assert.equal((await app.bank()).balance, 0);
  return app;
}

async function drink(app) {
  const additions = await Promise.all(Array.from({ length: 9 }, () => app.water.addWater(250, day)));
  assert.equal(additions.map(ok).filter(change => change.crossedGoal).length, 1);
}

async function checkDiary(app) {
  assert.equal((await app.setup.load('ru')).status, 'ready');
  assert.equal(ok(await app.profile.getProfile()).displayName, 'Анна');
  const diary = ok(await app.nutrition.getDay(day));
  assert.equal(diary.targets.energyCentiKcal, 210000);
  assert.equal(diary.summary.totals.energyCentiKcal, 22500);
  assert.equal(diary.diary.entries.length, 2);
  assert.deepEqual(diary.plan, { meals, missing: [] });
  const water = ok(await app.water.getDay(day));
  assert.equal(water.goalMl, 2125);
  assert.equal(water.consumedMl, 2250);
}

test('first run, chosen meals, rapid water taps and a correction survive a restart without double credit', async () => {
  const phone = device(), app = await setup(phone);
  await app.add('breakfast', 100);
  assert.deepEqual(ok(await app.nutrition.getDay(day)).plan.missing, ['dinner']);
  assert.equal((await app.bank()).balance, 17);
  await app.add('dinner', 150);
  assert.equal((await app.bank()).balance, 18);
  await drink(app);
  assert.equal(await app.recover(), true);
  assert.equal((await app.bank()).balance, 20);
  ok(await app.water.removeWater(250, day));
  ok(await app.water.addWater(250, day));
  const fresh = phone.start();
  assert.equal(await fresh.recover(), true);
  await checkDiary(fresh);
  assert.equal((await fresh.bank()).balance, 20);
});

test('a double confirmation across midnight keeps the selected dinner and separates both days after restart', async () => {
  const phone = device(), app = await setup(phone);
  await app.add('breakfast', 100);
  phone.advance(12 * 3600 - 1);
  ok(await app.water.addWater(250, day));
  const confirm = await app.select('dinner');
  phone.advance(2);
  phone.blockWallet(true);
  const [first, second] = await Promise.all([confirm(150), confirm(150)]);
  assert.equal(ok(first).rewardFailed, true);
  assert.deepEqual(ok(second), ok(first));
  assert.equal(ok(await app.nutrition.listPendingAdditions()).length, 1);
  phone.blockWallet(false);
  const fresh = phone.start();
  assert.equal(await fresh.recover(), true);
  const yesterday = ok(await fresh.nutrition.getDay(day));
  assert.deepEqual(yesterday.diary.entries.map(entry => entry.meal), meals);
  assert.equal(yesterday.summary.totals.energyCentiKcal, 22500);
  assert.deepEqual(yesterday.plan.missing, []);
  const today = ok(await fresh.nutrition.getDay(tomorrow));
  assert.deepEqual(today.diary.entries, []);
  assert.deepEqual(today.plan.missing, meals);
  assert.equal(ok(await fresh.water.getDay(day)).consumedMl, 250);
  assert.equal(ok(await fresh.water.getDay(tomorrow)).consumedMl, 0);
  const bank = await fresh.bank();
  assert.deepEqual(bank.state.ledger.filter(e => e.grant.eventType === 'mealLogged').map(e => e.grant.localDay), [day, tomorrow]);
  assert.equal(bank.state.ledger.some(e => e.grant.eventType === 'plannedMealsCompleted'), false);
  const reopened = phone.start();
  assert.equal(await reopened.recover(), true);
  assert.deepEqual(await reopened.bank(), bank);
});

test('meal plan, water and a completed workout recover together on the next day only once', async () => {
  const phone = device(), app = await setup(phone);
  await app.add('breakfast', 100);
  const template = ok(workouts.createWorkoutTemplate({ id: 'template', name: 'Дом', createdAt: phone.clock.now() }));
  const program = ok(workouts.addTemplateExercise(template, {
    id: 'exercise', exerciseId: 'push-up', plannedSets: [{ id: 'planned', order: 0, targetReps: 10 }],
  }, phone.clock.now(), exerciseCatalog));
  ok(await app.api.saveTemplate(program));
  const session = ok(await app.controller.start(app.controller.createStartRequest(program.id)));
  phone.advance(60);
  const recorded = ok(await app.controller.dispatch({
    type: 'completeSet', exerciseInstanceId: session.exercises[0].id,
    slotId: session.execution.exercises[0].sets[0].id, resultId: 'result', measurements: { reps: 12 },
  }));
  phone.advance(30);
  const resumed = phone.start();
  assert.deepEqual(ok(await resumed.controller.restore()), recorded);
  assert.equal(ok(resumed.controller.timer()).remaining, 60000);

  phone.blockWallet(true);
  ok(await resumed.controller.dispatch({ type: 'complete' }));
  assert.equal((await resumed.add('dinner', 150)).rewardFailed, true);
  await drink(resumed);
  assert.equal(await resumed.recover(), false);
  assert.equal((await resumed.bank()).balance, 17);
  await checkDiary(resumed);
  assert.equal(ok(await resumed.nutrition.listPendingAdditions()).length, 1);
  assert.equal(ok(await resumed.water.listPendingGoalCrossings()).length, 1);
  assert.equal(ok(await resumed.api.listPendingWorkoutCompletions()).length, 1);

  phone.advance(86400);
  phone.blockWallet(false);
  const fresh = phone.start();
  assert.equal(await fresh.recover(), true);
  await checkDiary(fresh);
  assert.deepEqual(ok(await fresh.nutrition.getDay(tomorrow)).plan.missing, meals);
  assert.equal(ok(await fresh.water.getDay(tomorrow)).consumedMl, 0);
  assert.deepEqual(ok(await fresh.nutrition.listPendingAdditions()), []);
  assert.deepEqual(ok(await fresh.water.listPendingGoalCrossings()), []);
  assert.deepEqual(ok(await fresh.api.listPendingWorkoutCompletions()), []);
  const bank = await fresh.bank();
  assert.equal(bank.balance, 23);
  assert.deepEqual(bank.state.ledger.map(entry => entry.grant.eventType).sort(), [
    'activeDayQualified', 'mealLogged', 'plannedMealsCompleted', 'waterGoalCompleted', 'welcomeReward', 'workoutCompleted',
  ]);
  assert.ok(bank.state.ledger.every(entry => entry.grant.localDay === day));

  const reopened = phone.start();
  const history = ok(await reopened.api.listWorkoutHistory());
  assert.deepEqual(history.map(entry => entry.id), [session.id]);
  const { createWorkoutHistoryRepeatController } = load('features/workouts/application/WorkoutHistoryController');
  const repeat = createWorkoutHistoryRepeatController(reopened.api, history[0].id, {
    nextId: phone.clock.nextId, canStart: () => workouts.success(),
  });
  const next = ok(await repeat.start(true, true));
  assert.notEqual(next.id, session.id);
  assert.equal(next.exercises[0].plannedSets[0].targetReps, 12);
  assert.deepEqual(next.exercises[0].sets, []);
  assert.equal(await reopened.recover(), true);
  assert.deepEqual(await reopened.bank(), bank);
  await reopened.add('breakfast', 100);
  assert.deepEqual(ok(await reopened.nutrition.getDay(tomorrow)).plan.missing, ['dinner']);
  assert.equal((await reopened.bank()).balance, 30);
  await reopened.add('dinner', 150);
  assert.equal((await reopened.bank()).balance, 31);
});
