const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = file => require(path.join(process.env.CHEBUFIT_BUILD, file));
const { createProfileService, decodeProfileState, normalizeDisplayName } = load('features/profile/index.js');
const { createKeyValueProfileRepository } = load('infrastructure/profile/KeyValueProfileRepository.js');
const { saveFutureWaterGoal } = load('application/profile/saveWaterGoal.js');
const { nameDraft, waterGoalDraft, nutritionGoalsDraft, validateNameDraft, validateWaterGoalDraft, validateNutritionGoalsDraft } = load('features/profile/model/settings.js');
const { createNutritionService } = load('features/nutrition/index.js');
const { createWaterService } = load('features/water/index.js');
const { createKeyValueNutritionRepository } = load('infrastructure/nutrition/KeyValueNutritionRepository.js');
const { createKeyValueWaterRepository } = load('infrastructure/water/KeyValueWaterRepository.js');
const { createOrangeWalletService } = load('features/rewards/index.js');
const { createKeyValueOrangeWalletRepository } = load('infrastructure/rewards/KeyValueOrangeWalletRepository.js');
const ok = result => { assert.equal(result.ok, true, JSON.stringify(result)); return result.value; };
let fixtures = 0;

function fixture() {
  const identity = 'profile-test-' + (++fixtures), data = new Map();
  let failedKey = null, failedReads = false, writes = 0;
  const storage = {
    async getItem(key) { if (failedReads) throw Error('read'); return data.get(key) ?? null; },
    async setItem(key, value) {
      if (failedKey && key.includes(failedKey)) throw Error('write');
      writes++;
      data.set(key, value);
    },
  };
  const service = (mode = 'real') => createProfileService({
    ...createKeyValueProfileRepository(storage, mode), identity: identity + '-' + mode,
  });
  return { data, storage, service, identity, fail: key => { failedKey = key; }, failReads: next => { failedReads = next; }, get writes() { return writes; } };
}

test('a missing profile has no display name and creates no storage or demonstration identity', async () => {
  const f = fixture();
  assert.deepEqual(ok(await f.service().getProfile()), { displayName: null });
  assert.deepEqual(ok(await f.service('developmentDemo').getProfile()), { displayName: null });
  assert.equal(f.writes, 0);
  assert.equal(f.data.size, 0);
});

test('name edits preserve Unicode, trim outer whitespace and persist across reload in separate modes', async () => {
  const f = fixture();
  assert.deepEqual(ok(await f.service().setDisplayName('  Руслан 🏋️  ')), { displayName: 'Руслан 🏋️' });
  assert.deepEqual(ok(await f.service().getProfile()), { displayName: 'Руслан 🏋️' });
  assert.deepEqual(ok(await f.service('developmentDemo').getProfile()), { displayName: null });
  ok(await f.service('developmentDemo').setDisplayName('Test'));
  assert.equal(ok(await f.service().getProfile()).displayName, 'Руслан 🏋️');
  assert.deepEqual(ok(await f.service().setDisplayName('   ')), { displayName: null });
  assert.deepEqual(nameDraft(ok(await f.service().getProfile())), { name: '' });
});

test('invalid names, corrupt JSON and unsupported profiles never replace saved data', async () => {
  const f = fixture(), service = f.service(), key = '@chebufit/profile/real';
  ok(await service.setDisplayName('Existing'));
  const before = f.data.get(key), writes = f.writes;
  for (const name of ['a'.repeat(61), 'first\nsecond', 'first\tsecond', 'x\u0000y']) {
    assert.equal((await service.setDisplayName(name)).error, 'invalidName');
    assert.equal(validateNameDraft({ name }).ok, false);
  }
  assert.equal(f.writes, writes);
  assert.equal(f.data.get(key), before);
  for (const raw of ['bad JSON', 'null', '[]', '{"schemaVersion":2}', '{"schemaVersion":1,"profile":{"displayName":" trim "}}']) {
    f.data.set(key, raw);
    assert.equal((await service.getProfile()).ok, false);
    assert.equal((await service.setDisplayName('Replacement')).ok, false);
    assert.equal(f.data.get(key), raw);
  }
  assert.equal(decodeProfileState({ schemaVersion: 1, profile: { displayName: 7 } }).ok, false);
  assert.equal(normalizeDisplayName('x'.repeat(60)).ok, true);
});

test('a failed save publishes no unconfirmed profile and a later retry succeeds', async () => {
  const f = fixture(), service = f.service(), updates = [];
  ok(await service.setDisplayName('Before'));
  const unsubscribe = service.subscribe(value => updates.push(value));
  f.fail('profile');
  assert.equal((await service.setDisplayName('After')).error, 'storageUnavailable');
  assert.deepEqual(updates, []);
  assert.equal(ok(await f.service().getProfile()).displayName, 'Before');
  f.fail(null);
  ok(await f.service().setDisplayName('After'));
  assert.deepEqual(updates, [{ displayName: 'After' }]);
  unsubscribe();
  f.failReads(true);
  assert.equal((await service.getProfile()).error, 'storageUnavailable');
  assert.equal((await service.setDisplayName('Another')).error, 'storageUnavailable');
});

test('profile services sharing storage serialize concurrent saves and isolate subscriber failures', async () => {
  const f = fixture(), service = f.service(), names = [];
  const unsubscribe = service.subscribe(profile => names.push(profile.displayName));
  const broken = service.subscribe(() => { throw Error('UI'); });
  const results = await Promise.all(['One', 'Two', 'Three'].map(name => f.service().setDisplayName(name)));
  results.forEach(ok);
  assert.deepEqual(names, ['One', 'Two', 'Three']);
  assert.equal(ok(await f.service().getProfile()).displayName, 'Three');
  unsubscribe(); broken();
});

test('goal forms parse Russian and English decimals into exact existing integer units', () => {
  assert.equal(ok(validateWaterGoalDraft({ water: '2,75' })), 2750);
  assert.equal(ok(validateWaterGoalDraft({ water: '.125' })), 125);
  const targets = ok(validateNutritionGoalsDraft({ energy: '2300,25', protein: '135,125', fat: '0', carbs: '280.75' }));
  assert.deepEqual(targets, { energyCentiKcal: 230025, proteinMg: 135125, fatMg: 0, carbsMg: 280750 });
  for (const locale of ['ru', 'en']) {
    assert.deepEqual(ok(validateNutritionGoalsDraft(nutritionGoalsDraft(targets, locale))), targets);
    assert.equal(ok(validateWaterGoalDraft(waterGoalDraft(2750, locale))), 2750);
    const maximum = { energyCentiKcal: Number.MAX_SAFE_INTEGER, proteinMg: Number.MAX_SAFE_INTEGER, fatMg: 0, carbsMg: 1 };
    assert.deepEqual(ok(validateNutritionGoalsDraft(nutritionGoalsDraft(maximum, locale))), maximum);
    assert.equal(ok(validateWaterGoalDraft(waterGoalDraft(Number.MAX_SAFE_INTEGER, locale))), Number.MAX_SAFE_INTEGER);
  }
});

test('goal forms reject zero water/calories, negative values, excess precision and overflow', () => {
  for (const water of ['', '0', '-1', 'NaN', '1e3', '1.0001', '9007199254740992']) {
    assert.deepEqual(validateWaterGoalDraft({ water }), { ok: false, errors: { water: true } });
  }
  for (const energy of ['', '0', '-1', '2.001', 'Infinity']) {
    assert.equal(validateNutritionGoalsDraft({ energy, protein: '0', fat: '0', carbs: '0' }).errors.energy, true);
  }
  const invalid = validateNutritionGoalsDraft({ energy: '2000', protein: '-1', fat: '1.0001', carbs: '' });
  assert.deepEqual(invalid, { ok: false, errors: { protein: true, fat: true, carbs: true } });
});

test('profile and goal edits preserve tracking, pending rewards and wallet history through normal service entry points', async () => {
  const f = fixture(), day = '2026-11-08', nextDay = '2026-11-09', stamp = '2026-11-08T12:00:00Z';
  const nutrition = createNutritionService({ ...createKeyValueNutritionRepository(f.storage, 'real'), identity: f.identity + '-nutrition' }, { now: () => stamp, nextId: () => 'tracked-food' });
  const water = createWaterService({ ...createKeyValueWaterRepository(f.storage, 'real'), identity: f.identity + '-water' }, { now: () => stamp });
  const wallet = createOrangeWalletService({ ...createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), identity: f.identity + '-wallet' }, { now: () => stamp });
  ok(await wallet.loadWallet());
  const walletBytes = f.data.get('@chebufit/orange-wallet/developmentDemo');
  const addition = ok(await nutrition.addEntry({
    localDate: day, meal: 'lunch', quantityGrams: 100,
    food: { foodId: 'apple', name: 'Apple', basis: 'per100g', nutrients: { energyCentiKcal: 5200, proteinMg: 300, fatMg: 200, carbsMg: 14000 } },
  }, { localDay: day, occurredAt: stamp }));
  ok(await water.addWater(2500, day));
  const waterBefore = JSON.parse(f.data.get('@chebufit/water/real'));
  const nutritionBefore = JSON.parse(f.data.get('@chebufit/nutrition/real'));
  ok(await f.service().setDisplayName('Local name'));
  const targets = ok(validateNutritionGoalsDraft({ energy: '2300', protein: '130', fat: '65', carbs: '300' }));
  ok(await nutrition.setTargets(targets));
  ok(await saveFutureWaterGoal(water, ok(validateWaterGoalDraft({ water: '3' })), day));
  const todayWater = ok(await water.getDay(day));
  assert.equal(todayWater.goalMl, 2500);
  assert.equal(todayWater.consumedMl, 2500);
  assert.equal(ok(await water.getDay(nextDay)).goalMl, 3000);
  const food = ok(await nutrition.getDay(day));
  assert.deepEqual(food.targets, targets);
  assert.deepEqual(food.diary.entries, [addition.entry]);
  assert.deepEqual(food.summary.totals, addition.view.summary.totals);
  assert.deepEqual(JSON.parse(f.data.get('@chebufit/nutrition/real')).pendingAdditions, nutritionBefore.pendingAdditions);
  assert.deepEqual(JSON.parse(f.data.get('@chebufit/water/real')).pendingGoalCrossings, waterBefore.pendingGoalCrossings);
  assert.equal(f.data.get('@chebufit/orange-wallet/developmentDemo'), walletBytes);
  f.fail('water');
  assert.equal((await water.setDefaultGoal(4000)).ok, false);
  ok(await f.service().setDisplayName('Still saved'));
  assert.equal(ok(await water.getDefaultGoal()), 3000);
  assert.equal(ok(await f.service().getProfile()).displayName, 'Still saved');
});

test('editing a future water goal before the first daily read preserves today and fails safely if loading fails', async () => {
  const f = fixture(), day = '2026-11-08', nextDay = '2026-11-09';
  const water = createWaterService({
    ...createKeyValueWaterRepository(f.storage, 'real'), identity: f.identity + '-future-water',
  }, { now: () => '2026-11-08T12:00:00Z' });
  assert.equal((await saveFutureWaterGoal(water, 0, day)).error, 'invalidGoal');
  assert.equal(f.writes, 0);
  f.failReads(true);
  assert.equal((await saveFutureWaterGoal(water, 3000, day)).error, 'storageUnavailable');
  assert.equal(f.writes, 0);
  f.failReads(false);
  ok(await saveFutureWaterGoal(water, 3000, day));
  assert.equal(ok(await water.getDay(day)).goalMl, 2500);
  assert.equal(ok(await water.getDay(day)).consumedMl, 0);
  assert.equal(ok(await water.getDay(nextDay)).goalMl, 3000);
  assert.deepEqual(ok(await water.listPendingGoalCrossings()), []);
});
