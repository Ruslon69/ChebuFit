const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.CHEBUFIT_BUILD, name));
const { createLanguagePreference, language } = load('shared/i18n/locale');
const { createOnboardingRepository } = load('infrastructure/onboarding/KeyValueOnboardingRepository');
const { exerciseCatalog } = load('application/workouts/exerciseCatalog');
const { workoutText } = load('features/workouts/model/workoutText');
const builder = load('features/workouts/model/workoutBuilder');
const { spokenWorkoutDuration } = load('features/workouts/model/activeWorkoutPresentation');
function memory() {
  const values = new Map();
  return { values, getItem: async k => values.get(k) ?? null, setItem: async (k, v) => values.set(k, v),
    getAllKeys: async () => [...values.keys()] };
}
test('first language choice never counts as a diary and persists across relaunches', async () => {
  const store = memory(), pref = createLanguagePreference();
  await pref.load(store, 'en-GB');
  assert.equal(pref.read(), 'en');
  assert.equal(await pref.save(store, 'ru'), true);
  assert.equal(await createOnboardingRepository(store, 'real').needsSetup(), true);
  const reopened = createLanguagePreference();
  await reopened.load(store, 'en-US');
  assert.equal(reopened.read(), 'ru');
});
test('failed and simultaneous language changes leave the confirmed preference intact', async () => {
  const pref = createLanguagePreference(), store = memory();
  const events = [];
  const stop = pref.subscribe(() => events.push(pref.read()));
  assert.deepEqual(await Promise.all([pref.save(store, 'en'), pref.save(store, 'ru')]), [true, false]);
  assert.equal(await pref.save({ setItem: async () => { throw Error('unavailable'); } }, 'ru'), false);
  assert.deepEqual(events, ['en']);
  assert.equal(pref.read(), 'en');
  stop();
});
test('all 60 exercises have English instructions, matching tip counts and stable identities', async () => {
  const original = exerciseCatalog.getAll(), store = memory();
  await language.save(store, 'en');
  const english = exerciseCatalog.getAll();
  assert.equal(english.length, 60);
  for (const [index, e] of english.entries()) {
    assert.equal(e, original.find(entry => entry.id === e.id));
    const { en, ru } = e.content;
    assert.equal(en.instructions.length, 4);
    assert.equal(en.tips?.length ?? 0, ru.tips?.length ?? 0);
    assert.doesNotMatch(JSON.stringify(en), /[а-яё]/i);
    if (index) assert.ok(english[index - 1].content.en.name.localeCompare(en.name, 'en') <= 0);
    assert.equal(builder.exerciseName(e), en.name);
  }
  await language.save(store, 'ru');
  assert.deepEqual(exerciseCatalog.getAll(), original);
});
test('switching languages preserves raw drafts and changes timer speech, labels and counts', async () => {
  const store = memory();
  const key = '@chebufit/workout-drafts/real';
  store.values.set(key, '{"reps":"8","weight":"1,"}');
  await language.save(store, 'en');
  assert.equal(builder.exerciseCount(21), '21 exercises');
  assert.equal(builder.targetLabels.weight, 'Weight, kg');
  assert.equal(spokenWorkoutDuration(81000), '1 minute, 21 seconds');
  assert.equal(workoutText('Подход $1$2', 2, workoutText(' · дополнительный')), 'Set 2 · extra');
  assert.equal(workoutText('Начать тренировку. $1', 'Дом $1'), 'Start workout. Дом $1');
  await language.save(store, 'ru');
  assert.equal(builder.targetLabels.weight, 'Вес, кг');
  assert.equal(spokenWorkoutDuration(81000), '1 минута, 21 секунда');
  assert.equal(store.values.get(key), '{"reps":"8","weight":"1,"}');
});
test('support and privacy content works in both languages without a made-up public contact', () => {
  const pages = require('../src/features/settings/model/help.json');
  for (const name of ['privacy', 'support']) {
    assert.equal(pages.ru[name].items.length, pages.en[name].items.length);
    assert.doesNotMatch(JSON.stringify(pages.en[name]), /[а-яё]/i);
    for (const locale of ['ru', 'en']) assert.ok(pages[locale][name].items.every(([title, text]) => title && text));
  }
  assert.match(JSON.stringify(pages.en.privacy), /Open Food Facts/);
  assert.match(JSON.stringify(pages.ru.privacy), /Open Food Facts/);
});
