const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.CHEBUFIT_BUILD, name));
const { createFirstRun } = load('features/onboarding/model/firstRun');
const { createOnboardingRepository } = load('infrastructure/onboarding/KeyValueOnboardingRepository');
const { createProfileService } = load('features/profile');
const { createWaterService } = load('features/water');
const { createNutritionService } = load('features/nutrition');
const { createKeyValueProfileRepository } = load('infrastructure/profile/KeyValueProfileRepository');
const { createKeyValueWaterRepository } = load('infrastructure/water/KeyValueWaterRepository');
const { createKeyValueNutritionRepository } = load('infrastructure/nutrition/KeyValueNutritionRepository');

const preferences = { name: '  Анна  ', water: '2,125', energy: '2100.25', protein: '100,1', fat: '60', carbs: '250' };
const marker = '@chebufit/onboarding/real';

function fixture() {
  const values = new Map();
  const storage = {
    getItem: async key => values.get(key) ?? null,
    getAllKeys: async () => [...values.keys()],
    setItem: async (key, value) => { values.set(key, value); },
  };
  function start(mode = 'real') {
    const clock = { now: () => '2026-12-24T09:00:00.000Z', nextId: () => 'food-id' };
    const services = {
      profile: createProfileService(createKeyValueProfileRepository(storage, mode)),
      nutrition: createNutritionService(createKeyValueNutritionRepository(storage, mode), clock),
      water: createWaterService(createKeyValueWaterRepository(storage, mode), clock),
    };
    return { ...services, ...createFirstRun(createOnboardingRepository(storage, mode), services) };
  }
  return { start, values, storage };
}

test('setup reads real defaults with localized decimals and creates no day, profile or reward', async () => {
  const { start, values } = fixture();
  const app = start();
  const result = await app.load('ru');
  assert.equal(result.status, 'setup');
  assert.equal(result.draft.name, '');
  assert.equal(result.draft.water, '2,5');
  assert.equal((await app.load('en')).draft.water, '2.5');
  assert.equal(values.size, 0);
});

test('skip writes only completion, survives restart and respects mode isolation', async () => {
  const { start, values } = fixture();
  assert.equal((await start().complete()).ok, true);
  assert.deepEqual([...values.keys()], [marker]);
  assert.equal((await start().load('ru')).status, 'ready');
  assert.equal((await start('developmentDemo').load('ru')).status, 'setup');
});

test('upgrading an existing diary skips setup without decoding or overwriting its data', async () => {
  for (const suffix of ['water/real', 'profile/real', 'workouts/real/head', 'nutrition/real', 'orange-wallet/real']) {
    const { start, values } = fixture();
    values.set('@chebufit/' + suffix, 'existing');
    const before = [...values];
    assert.equal((await start().load('ru')).status, 'ready');
    assert.deepEqual([...values], before);
  }
});

test('other apps and demo diaries do not suppress a new real profile', async () => {
  const { start, values } = fixture();
  values.set('@chebufit/water/developmentDemo', 'demo');
  values.set('@other/profile/real', 'unrelated');
  assert.equal((await start().load('ru')).status, 'setup');
});

test('a successful setup supplies the very first day and persists exact canonical units', async () => {
  const { start, values } = fixture();
  assert.deepEqual(await start().complete(preferences), { ok: true });
  const app = start();
  assert.equal((await app.load('ru')).status, 'ready');
  assert.equal((await app.profile.getProfile()).value.displayName, 'Анна');
  assert.deepEqual((await app.nutrition.getTargets()).value,
    { energyCentiKcal: 210025, proteinMg: 100100, fatMg: 60000, carbsMg: 250000 });
  assert.deepEqual(JSON.parse(values.get('@chebufit/water/real')).dailyRecords, []);
  assert.deepEqual(JSON.parse(values.get('@chebufit/nutrition/real')).diaries, []);
  const day = (await app.water.getDay('2026-12-24')).value;
  assert.equal(day.goalMl, 2125);
  assert.equal(day.consumedMl, 0);
  assert.equal(values.has('@chebufit/orange-wallet/real'), false);
});

test('blank name is allowed and all invalid goals are reported before the first write', async () => {
  const { start, values } = fixture();
  const app = start();
  const result = await app.complete({ ...preferences, name: 'a\nb', energy: '0', water: '-1', fat: '0.0001' });
  assert.deepEqual(result, { ok: false, errors: { name: true, energy: true, water: true, fat: true } });
  assert.equal(values.size, 0);
  assert.equal((await app.complete({ ...preferences, name: '' })).ok, true);
  assert.equal((await app.profile.getProfile()).value.displayName, null);
});

test('failed reads can be retried without creating or replacing user data', async () => {
  const { start, storage, values } = fixture();
  const keys = storage.getAllKeys;
  storage.getAllKeys = async () => { throw Error('unavailable'); };
  assert.equal((await start().load('ru')).status, 'error');
  assert.equal(values.size, 0);
  storage.getAllKeys = keys;
  assert.equal((await start().load('ru')).status, 'setup');
});

test('partial save reopens with committed fields, then a successful retry finishes', async () => {
  const { start, storage, values } = fixture();
  const write = storage.setItem;
  storage.setItem = async (key, value) => {
    if (key.includes('nutrition')) throw Error('disk');
    await write(key, value);
  };
  assert.equal((await start().complete(preferences)).ok, false);
  assert.equal(values.has('@chebufit/profile/real'), false);
  const resumed = await start().load('ru');
  assert.equal(resumed.status, 'setup');
  assert.equal(resumed.draft.water, '2,125');
  storage.setItem = write;
  assert.equal((await start().complete(preferences)).ok, true);
  assert.equal((await start().load('ru')).status, 'ready');
});

test('a failed completion marker does not pretend setup was saved or lose the saved name', async () => {
  const { start, storage } = fixture();
  const write = storage.setItem;
  storage.setItem = async (key, value) => {
    if (key === marker && value === 'done-v1') throw Error('disk');
    await write(key, value);
  };
  assert.equal((await start().complete(preferences)).ok, false);
  const resumed = await start().load('ru');
  assert.equal(resumed.status, 'setup');
  assert.equal(resumed.draft.name, 'Анна');
  assert.equal(resumed.draft.energy, '2100,25');
});

test('Today displays the exact first water goal and remaining millilitres in both locales', () => {
  const { createTodayFormatters } = load('features/today/model/messages');
  const ru = createTodayFormatters('ru');
  assert.equal(ru.litres(2125), '2,125');
  assert.equal(ru.litres(2500), '2,5');
  assert.equal(ru.litres(1), '0,001');
  assert.equal(ru.litres(0), '0');
  assert.equal(createTodayFormatters('en').litres(2125), '2.125');
});
