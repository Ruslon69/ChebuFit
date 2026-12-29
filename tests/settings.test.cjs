const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { createWeightVisibility } = require(path.join(process.env.CHEBUFIT_BUILD, 'features/settings/model/visibility'));
const { formatVersion } = require(path.join(process.env.CHEBUFIT_BUILD, 'features/settings/model/version'));

test('settings and feedback distinguish native builds of the same version', () => {
  assert.equal(formatVersion('1.0.0', '3'), '1.0.0 (3)');
  assert.equal(formatVersion('1.0.0', '4.1'), '1.0.0 (4.1)');
});

test('Expo Go and platforms without an iOS build show the version alone', () => {
  for (const build of [null, undefined, ' ', '']) {
    assert.equal(formatVersion('1.0.0', build), '1.0.0');
  }
});

test('a hidden weight never flashes on startup and only the active diary preference changes', async () => {
  const data = new Map([['@chebufit/measurements/real', 'untouched']]);
  const store = { getItem: async key => data.get(key) ?? null, setItem: async (key, value) => data.set(key, value) };
  const real = createWeightVisibility(store, 'real');
  await real.load();
  assert.equal(real.getSnapshot().visible, true);
  await real.save(false);
  const reopened = createWeightVisibility(store, 'real');
  const seen = [reopened.getSnapshot().visible];
  const stop = reopened.subscribe(() => seen.push(reopened.getSnapshot().visible));
  await reopened.load();
  assert.deepEqual(seen, [false, false, false]);
  stop();
  const demo = createWeightVisibility(store, 'developmentDemo');
  await demo.load();
  assert.equal(demo.getSnapshot().visible, true);
  assert.equal(data.size, 2);
  assert.equal(data.get('@chebufit/measurements/real'), 'untouched');
  await reopened.save(true);
  assert.equal(reopened.getSnapshot().visible, true);
  assert.equal(seen.length, 3);
});

test('unreadable preferences keep weight hidden, block writes and allow retry', async () => {
  let attempts = 0, writes = 0;
  const preference = createWeightVisibility({
    async getItem() {
      if (++attempts === 1) throw Error('unavailable');
      return attempts === 2 ? 'unknown' : 'show';
    },
    async setItem() { writes++; },
  }, 'real');
  for (let i = 0; i < 2; i++) {
    await preference.load();
    assert.deepEqual(preference.getSnapshot(), { status: 'readError', visible: false });
    await preference.save(true);
  }
  assert.equal(writes, 0);
  await preference.load();
  assert.deepEqual(preference.getSnapshot(), { status: 'ready', visible: true });
});

test('failed save preserves hidden weight and overlapping changes cannot overwrite the first write', async () => {
  const saved = [];
  const preference = createWeightVisibility({
    getItem: async () => 'hide',
    async setItem(key, value) {
      saved.push(value);
      if (saved.length === 1) throw Error('storage');
    },
  }, 'real');
  await preference.load();
  await preference.save(true);
  assert.deepEqual(preference.getSnapshot(), { status: 'writeError', visible: false });
  const update = preference.save(true);
  assert.equal(preference.getSnapshot().visible, false);
  await Promise.all([update, preference.save(false)]);
  assert.deepEqual(saved, ['show', 'show']);
  assert.deepEqual(preference.getSnapshot(), { status: 'ready', visible: true });
});

test('a committed hide survives a lost acknowledgement without briefly revealing weight', async () => {
  let saved = null;
  const store = {
    getItem: async () => saved,
    async setItem(_, value) { saved = value; throw Error('lost acknowledgement'); },
  };
  const preference = createWeightVisibility(store, 'real');
  await preference.load();
  const seen = [];
  preference.subscribe(() => seen.push(preference.getSnapshot().visible));
  await preference.save(false);
  assert.deepEqual(seen, [false, false]);
  const reopened = createWeightVisibility(store, 'real');
  await reopened.load();
  assert.deepEqual(preference.getSnapshot(), { status: 'ready', visible: false });
  assert.deepEqual(reopened.getSnapshot(), preference.getSnapshot());
});

test('an uncertain weight setting stays hidden until a successful reread', async () => {
  let reads = 0, writes = 0;
  const preference = createWeightVisibility({
    async getItem() {
      if (++reads === 2) throw Error('offline storage');
      return 'show';
    },
    async setItem() { writes++; throw Error('unconfirmed write'); },
  }, 'real');
  await preference.load();
  await preference.save(false);
  assert.deepEqual(preference.getSnapshot(), { status: 'readError', visible: false });
  await preference.save(true);
  assert.equal(writes, 1);
  await preference.load();
  assert.deepEqual(preference.getSnapshot(), { status: 'ready', visible: true });
});
