const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const load = name => require(path.join(process.env.CHEBUFIT_BUILD, name));
const w = load('features/workouts');
const { exerciseCatalog } = load('application/workouts/exerciseCatalog');
const { createActiveWorkoutUIController } = load('features/workouts/application/ActiveWorkoutUIController');
const { createKeyValueWorkoutRepository } = load('infrastructure/workouts/KeyValueWorkoutRepository');
const { createKeyValueWorkoutDraftRepository } = load('infrastructure/workouts/KeyValueWorkoutDraftRepository');
const ok = result => { assert.equal(result.ok, true, JSON.stringify(result)); return result.value; };
const key = '@chebufit/workout-draft/real/v1';
const head = '@chebufit/workouts/real/head';
let scope = 0;

async function device(empty = false) {
  const values = new Map();
  let time = Date.parse('2026-12-24T11:00:00Z'), counter = 0;
  const clock = { now: () => new Date(time).toISOString(), nextId: () => 'id-' + ++counter };
  const drive = {
    getItem: async k => values.get(k) ?? null,
    async setItem(k, v) { values.set(k, v); },
    async removeItem(k) { values.delete(k); },
  };
  function launch() {
    const storage = { ...drive };
    const repo = createKeyValueWorkoutRepository(storage, 'real');
    const api = w.createWorkoutService({ ...repo, identity: 'launch-' + ++scope }, exerciseCatalog, clock);
    const drafts = createKeyValueWorkoutDraftRepository(storage, 'real');
    const core = w.createActiveWorkoutController(api, clock);
    const ui = createActiveWorkoutUIController(core, api, { ...clock, drafts });
    return { ui, api, storage, clock, state: ui.getSnapshot, form: id => ui.getSnapshot().forms[id] };
  }
  const app = launch();
  const phone = { ...app, values, advance() { time += 15000; }, async restart() {
    const fresh = launch();
    ok(await fresh.ui.recover());
    return fresh;
  } };
  if (empty) return phone;
  let template = ok(w.createWorkoutTemplate({ id: 'template', name: 'Тест', createdAt: clock.now() }));
  template = ok(w.addTemplateExercise(template, {
    id: 'first', exerciseId: 'push-up', plannedSets: [{ id: 'reps', order: 0, targetReps: 10 }],
  }, clock.now(), exerciseCatalog));
  template = ok(w.addTemplateExercise(template, {
    id: 'second', exerciseId: 'plank', plannedSets: [{ id: 'time', order: 0, targetDuration: 30000 }],
  }, clock.now(), exerciseCatalog));
  ok(await app.api.saveTemplate(template));
  ok(await app.ui.recover());
  ok(await app.ui.startTemplate(template.id));
  return phone;
}

test('restart restores partial decimals, blanks and selection without writing the workout or paying rewards', async () => {
  const f = await device();
  const before = [...f.values];
  f.ui.text('time', 'duration', '14,');
  f.ui.text('time', 'weight', '0');
  await f.ui.flushDraft();
  assert.equal(f.state().draftStatus, 'saved');
  assert.deepEqual([...f.values].filter(([k]) => k !== key), before);
  assert.equal(await createKeyValueWorkoutDraftRepository(f.storage, 'developmentDemo').load(), null);
  const next = await f.restart();
  assert.equal(next.state().selectedExerciseId, next.state().active.session.exercises[1].id);
  assert.equal(next.form('time').inputs.duration, '14,');
  assert.equal(next.form('time').inputs.weight, '0');
  assert.equal(next.ui.hasUnsavedInputs(), true);
  assert.deepEqual(ok(await next.api.listPendingWorkoutCompletions()), []);
  assert.equal((await next.ui.skip('time')).path, 'unsavedValues');
  next.ui.text('reps', 'reps', '');
  await next.ui.flushDraft();
  const again = await f.restart();
  assert.equal(again.form('reps').inputs.reps, '');
  again.ui.resetForm('time');
  again.ui.resetForm('reps');
  await again.ui.flushDraft();
  assert.equal(f.values.has(key), false);
  assert.deepEqual([...f.values], before);
  ok(await again.ui.skip('time'));
});

test('recording one slot leaves the other draft, editing survives restart and never replaces an acknowledged result', async () => {
  const f = await device();
  f.ui.text('time', 'duration', '42,5');
  f.ui.text('reps', 'reps', '12');
  ok(await f.ui.record('reps'));
  await f.ui.flushDraft();
  assert.deepEqual(JSON.parse(f.values.get(key)).sets.map(item => item.slotId), ['time']);
  f.ui.edit('reps');
  f.ui.text('reps', 'reps', '15');
  await f.ui.flushDraft();
  const oldDraft = f.values.get(key);
  f.advance();
  const next = await f.restart();
  assert.equal(next.form('reps').editing, true);
  assert.equal(next.form('reps').inputs.reps, '15');
  assert.equal(next.state().active.session.exercises[0].sets[0].reps, 12);
  next.ui.text('reps', 'reps', '17');
  ok(await next.ui.record('reps'));
  await next.ui.flushDraft();
  f.values.set(key, oldDraft);
  const again = await f.restart();
  assert.equal(again.form('reps').editing, false);
  assert.equal(again.form('reps').inputs.reps, '17');
  assert.equal(again.form('time').inputs.duration, '42,5');
  assert.equal(again.ui.requestFinish().path, 'unsavedValues');
  ok(await again.ui.record('time'));
  await again.ui.flushDraft();
  assert.equal(f.values.has(key), false);
  assert.equal(again.state().active.session.exercises[1].sets[0].duration, 42500);
});

test('interruption before or after a workout commit restores either the draft or one recorded set', async () => {
  for (const committed of [false, true]) {
    const f = await device();
    f.ui.text('reps', 'reps', '21');
    await f.ui.flushDraft();
    const save = f.storage.setItem;
    f.storage.setItem = async (k, v) => {
      if (k !== head || committed) await save(k, v);
      if (k === head) throw Error('interrupted');
    };
    assert.equal((await f.ui.record('reps')).error, committed ? 'writeUncertain' : 'storageUnavailable');
    const next = await f.restart();
    assert.equal(next.form('reps').inputs.reps, '21');
    assert.equal(next.ui.hasUnsavedInputs(), !committed);
    if (!committed) ok(await next.ui.record('reps'));
    await next.ui.flushDraft();
    assert.equal(next.state().active.session.exercises[0].sets.length, 1);
    assert.deepEqual(ok(await next.api.listWorkoutHistory()), []);
  }
});

test('a late write cannot resurrect a reset draft and a failing draft store leaves ordinary recording usable', async () => {
  const f = await device();
  const save = f.storage.setItem;
  let release;
  const barrier = new Promise(resolve => { release = resolve; });
  f.storage.setItem = async (k, v) => { if (k === key) await barrier; await save(k, v); };
  f.ui.text('reps', 'reps', '13');
  await Promise.resolve();
  f.ui.text('reps', 'reps', '14');
  f.ui.resetForm('reps');
  release();
  await f.ui.flushDraft();
  assert.equal(f.values.has(key), false);
  f.storage.setItem = async (k, v) => {
    if (k === key) throw Error('draft unavailable');
    await save(k, v);
  };
  f.ui.text('reps', 'reps', '18');
  await f.ui.flushDraft();
  assert.equal(f.state().draftStatus, 'failed');
  assert.equal(f.form('reps').inputs.reps, '18');
  ok(await f.ui.record('reps'));
  await f.ui.flushDraft();
  assert.equal((await f.restart()).form('reps').inputs.reps, '18');
});

test('stale finish cannot discard newly typed input and a confirmed cancellation clears it', async () => {
  const f = await device();
  ok(await f.ui.record('reps'));
  const review = ok(f.ui.requestFinish());
  f.ui.text('time', 'duration', '5,');
  await f.ui.flushDraft();
  const stale = f.values.get(key);
  assert.equal((await f.ui.finish(review.session)).path, 'unsavedValues');
  ok(await f.ui.cancel(ok(f.ui.requestCancel()).id));
  await f.ui.flushDraft();
  assert.equal(f.values.has(key), false);
  f.values.set(key, stale);
  const next = await f.restart();
  ok(await next.ui.startTemplate('template'));
  assert.equal(next.ui.hasUnsavedInputs(), false);
  const again = await f.restart();
  assert.equal(again.form('time').inputs.duration, '30');
});

test('bad draft data never changes a workout or an existing rest timer', async () => {
  const f = await device();
  ok(await f.ui.record('reps'));
  f.ui.text('time', 'duration', '10');
  await f.ui.flushDraft();
  const draft = JSON.parse(f.values.get(key));
  const committed = f.state().active.session;
  for (const broken of ['{', JSON.stringify({ ...draft, schemaVersion: 2 }),
    JSON.stringify({ ...draft, sets: [draft.sets[0], draft.sets[0]] }),
    JSON.stringify({ ...draft, sets: [{ ...draft.sets[0], inputs: { duration: 123 } }] })]) {
    f.values.set(key, broken);
    const next = await f.restart();
    assert.equal(next.state().phase, 'ready');
    assert.equal(next.state().draftStatus, 'failed');
    assert.equal(next.ui.hasUnsavedInputs(), false);
    assert.deepEqual(next.state().active.session, committed);
    next.ui.text('time', 'duration', '25');
    await next.ui.flushDraft();
    next.ui.resetForm('time');
    await next.ui.flushDraft();
    assert.equal(f.values.get(key), broken);
  }
});

test('program editor to history repeat preserves confirmed results, rest, draft and one reward across restarts', async () => {
  const { createWorkoutBuilderController } = load('features/workouts/application/WorkoutBuilderController');
  const { createWorkoutHistoryController, createWorkoutHistoryRepeatController } = load('features/workouts/application/WorkoutHistoryController');
  const { createWorkoutCompletionRewards } = load('application/workouts/WorkoutCompletionRewards');
  const { createOrangeWalletService } = load('features/rewards');
  const { createKeyValueOrangeWalletRepository } = load('infrastructure/rewards/KeyValueOrangeWalletRepository');
  const f = await device(true);
  ok(await f.ui.recover());
  const editor = createWorkoutBuilderController(f.api, exerciseCatalog, f.clock);
  await editor.load();
  editor.text('name', 'Утренняя тренировка');
  editor.addExercises(['push-up', 'plank']);
  const program = editor.getSnapshot().draft.template;
  const [first, second] = program.exercises.map(entry => entry.plannedSets[0].id);
  editor.target(first, 'reps', '10');
  editor.target(second, 'duration', '25');
  assert.equal(await editor.save(), true);
  ok(await f.ui.startTemplate(program.id));
  f.ui.text(first, 'reps', '12');
  ok(await f.ui.record(first));
  f.advance();
  ok(await f.ui.rest('pauseRest'));
  f.ui.text(second, 'duration', '32,');
  await f.ui.flushDraft();
  f.advance();
  const resumed = await f.restart();
  assert.equal(resumed.state().active.session.execution.timer.remaining, 75000);
  assert.equal(resumed.form(second).inputs.duration, '32,');
  ok(await resumed.ui.rest('resumeRest'));
  resumed.ui.text(second, 'duration', '32,5');
  ok(await resumed.ui.record(second));
  await resumed.ui.flushDraft();
  const completed = ok(await resumed.ui.finish(ok(resumed.ui.requestFinish()).session));
  assert.equal(completed.status, 'completed');
  assert.equal(f.values.has(key), false);

  const next = await f.restart();
  assert.equal(next.state().active.session, null);
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(next.storage, 'real'), f.clock);
  const workflow = createWorkoutCompletionRewards(wallet, next.api);
  await workflow.recover();
  assert.equal(ok(await wallet.loadWallet()).balance, 18);
  const history = createWorkoutHistoryController(next.api);
  ok(await history.load());
  assert.equal(history.getSnapshot().history.length, 1);
  assert.equal(history.getSnapshot().history[0].completedSetCount, 2);
  const repeat = createWorkoutHistoryRepeatController(next.api, completed.id, {
    nextId: f.clock.nextId, canStart: () => w.success(),
  });
  const session = ok(await repeat.start(true, true));
  assert.equal(session.exercises[0].plannedSets[0].targetReps, 12);
  assert.equal(session.exercises[1].plannedSets[0].targetDuration, 32500);
  assert.ok(session.exercises.every(row => row.sets.length === 0));
  assert.equal(ok(await next.ui.recover(true)).id, session.id);
  assert.equal(next.ui.hasUnsavedInputs(), false);
  await workflow.recover();
  assert.equal(ok(await wallet.loadWallet()).balance, 18);
  history.dispose();
});
