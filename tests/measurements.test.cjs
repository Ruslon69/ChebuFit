const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const load = name => require(path.join(process.env.CHEBUFIT_BUILD, name));
const { parseReading, parseDay, series, chartPoints, displayValue } = load('features/progress/model/measurements');
const { createMeasurementService } = load('features/progress/application/MeasurementService');
const { createMeasurementRepository } = load('infrastructure/progress/KeyValueMeasurementRepository');
const { createWeightRecovery } = load('application/progress/weightRewards');
const { createOrangeWalletService } = load('features/rewards');
const { createKeyValueOrangeWalletRepository } = load('infrastructure/rewards/KeyValueOrangeWalletRepository');
const day = '2026-12-24';
const entry = (value, date = day, metric = 'weight') => ({ metric, day: date, value });
function fixture() {
  const values = new Map();
  let time = new Date(day + 'T12:00:00');
  let failure = null;
  const store = {
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      if (failure && key.includes(failure)) throw Error('unavailable');
      values.set(key, value);
    },
  };
  const make = (mode = 'real') => createMeasurementService(createMeasurementRepository(store, mode), () => time);
  const service = make();
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(store, 'real'), { now: () => time.toISOString() });
  const recover = createWeightRecovery(service, wallet);
  const notices = [];
  return { values, make, service, wallet, run: () => recover(n => notices.push(n.amount)), notices,
    fail: value => { failure = value; }, date: date => { time = new Date(date + 'T12:00:00'); } };
}

test('weight uses grams, circumferences use mm and accept both separators', () => {
  assert.equal(parseReading('weight', '78,025'), 78025);
  assert.equal(parseReading('waist', '81.3'), 813);
  assert.equal(displayValue('weight', 78025, 'ru'), '78,025');
  assert.equal(displayValue('chest', 1010, 'en'), '101');
  assert.equal(displayValue('weight', -600, 'ru'), '−0,6');
  for (const bad of ['0','-1','','1e3','1.0001','1,2.1','NaN','Infinity']) assert.equal(parseReading('weight', bad), null);
  assert.equal(parseReading('hips', '102.12'), null);
});
test('calendar rejects future, impossible and malformed dates', () => {
  assert.equal(parseDay('29.02.2024', day), '2024-02-29');
  for (const bad of ['29.02.2025','25.12.2026','32.01.2026','1.1.25','']) assert.equal(parseDay(bad, day), null);
});
test('reading an empty diary is side-effect free, real and demo persist separately', async () => {
  const { values, make, service } = fixture();
  assert.deepEqual((await service.read()).readings, []);
  assert.equal(values.size, 0);
  await service.change(entry(81000), null);
  assert.deepEqual((await make().read()).readings, [entry(81000)]);
  assert.deepEqual((await make('developmentDemo').read()).readings, []);
});
test('simultaneous changes reject stale values, edits and deletes affect only one metric on one date', async () => {
  const { service } = fixture();
  assert.deepEqual(await Promise.all([service.change(entry(80300), null), service.change(entry(88000), null)]), ['saved','conflict']);
  await service.change(entry(800, day, 'waist'), null);
  await service.change(entry(80400), 80300);
  assert.equal((await service.read()).readings.length, 2);
  assert.equal(await service.change(entry(80300), 80300, true), 'conflict');
  await service.change(entry(80400), 80400, true);
  assert.deepEqual((await service.read()).readings, [entry(800, day, 'waist')]);
});
test('invalid readings, corrupt or unsupported storage cannot replace existing values', async () => {
  const { values, service } = fixture();
  for (const bad of [entry(0),entry(0.5),entry(1,'2026-12-25'),entry(1,day,'other')]) await assert.rejects(service.change(bad, null));
  for (const raw of ['{', '{"schemaVersion":2}', JSON.stringify({schemaVersion:1, readings:[entry(1),entry(2)], pending:[]})]) {
    const key = '@chebufit/measurements/real';
    values.set(key, raw);
    await assert.rejects(service.change(entry(800), null));
    assert.equal(values.get(key),raw);
  }
});
test('30 days includes today and 29 preceding calendar days, results sorted and isolated', () => {
  const points = [entry(70000),entry(68000,'2026-11-24'),entry(999,day,'hips'),entry(69000,'2026-11-25')];
  assert.deepEqual(series(points,'weight',day,30).map(p=>p.value),[69000,70000]);
  assert.equal(series(points,'weight',day,90).length,3);
  assert.equal(series(points,'waist',day).length,0);
});
test('chart uses real dates, handles ties and preserves peaks within a bounded number of points', () => {
  const small = chartPoints(['2026-03-28','2026-03-29','2026-04-01'].map(d=>entry(80000,d)));
  assert.deepEqual(small.map(p=>p.x), [0,0.25,1]);
  assert.ok(small.every(p=>p.y===0.5));
  const large = Array.from({length:1000},(_,i)=>entry(i===95?10:i===611?100:70,new Date(Date.UTC(2020,0,i+1)).toISOString().slice(0,10)));
  const chart = chartPoints(large);
  assert.ok(chart.length<=62 && chart.some(p=>p.value===10) && chart.some(p=>p.value===100));
  assert.equal(chart[0].x,0);
  assert.equal(chart.at(-1).x,1);
});
test('weight qualifies for weekly and welcome grants only, independent of direction and deletion', async () => {
  const f = fixture();
  await f.service.change(entry(80000), null);
  await Promise.all([f.run(),f.run()]);
  await f.service.change(entry(79000), 80000);
  await f.service.change(entry(79000), 79000, true);
  await f.service.change(entry(81000), null);
  await f.run();
  for (const d of ['2026-12-27','2026-12-28']) {
    f.date(d);
    await f.service.change(entry(82000,d), null);
    await f.run();
  }
  assert.deepEqual(f.notices,[11,1]);
  const wallet = (await f.wallet.loadWallet()).value;
  assert.equal(wallet.balance,12);
  assert.deepEqual(wallet.state.ledger.map(e=>e.grant.eventType),['weightLogged','welcomeReward','weightLogged']);
  assert.ok(!JSON.stringify(wallet.state.ledger).includes('82000'));
});
test('no reward for backfill, circumference or failed write', async () => {
  const f=fixture();
  await f.service.change(entry(70000,'2026-12-23'), null);
  await f.service.change(entry(840,day,'waist'), null);
  f.fail('measurements');
  await assert.rejects(f.service.change(entry(71000),null));
  assert.deepEqual((await f.service.read()).pending,[]);
  assert.equal(await f.run(),true);
  assert.deepEqual(f.notices,[]);
});
test('a cached failed write cannot earn a weight reward until the reading is durable', async () => {
  const f = fixture();
  let cached = null, offline = true;
  const store = {
    getItem: async key => cached ?? f.values.get(key) ?? null,
    setItem: async (key, value) => {
      cached = value;
      if (offline) throw Error('disk full');
      f.values.set(key, value);
    },
  };
  const service = createMeasurementService(createMeasurementRepository(store, 'real'), () => new Date(day + 'T12:00:00'));
  const recover = createWeightRecovery(service, f.wallet);
  const run = () => recover(n => f.notices.push(n.amount));
  await assert.rejects(service.change(entry(71000), null), /disk full/);
  assert.equal(await run(), false);
  assert.equal((await f.wallet.loadWallet()).value.balance, 0);
  assert.deepEqual((await f.make().read()).readings, []);
  assert.deepEqual(f.notices, []);
  offline = false;
  assert.deepEqual(await Promise.all([run(), run()]), [true, true]);
  const restarted = await f.make().read();
  assert.deepEqual(restarted.readings, [entry(71000)]);
  assert.deepEqual(restarted.pending, []);
  assert.equal((await f.wallet.loadWallet()).value.balance, 11);
  assert.deepEqual(f.notices, [11]);
});

test('a failed notification cannot block a second pending week', async () => {
  const f = fixture();
  await f.service.change(entry(80000), null);
  f.date('2026-12-28');
  await f.service.change(entry(79900, '2026-12-28'), null);
  const recover = createWeightRecovery(f.service, f.wallet);
  assert.equal(await recover(() => { throw Error('view closed'); }), true);
  assert.deepEqual((await f.service.read()).pending, []);
  assert.equal((await f.wallet.loadWallet()).value.balance, 12);
});

test('failure and restart preserve the original credit week and acknowledge only once', async () => {
  const f=fixture();
  await f.service.change(entry(80000),null);
  f.fail('orange-wallet');
  assert.equal(await f.run(),false);
  assert.equal((await f.service.read()).pending.length,1);
  f.date('2026-12-28');
  f.fail(null);
  const interrupted = createWeightRecovery({
    ...f.service,
    acknowledge: async () => { throw Error('interrupted after credit'); },
  }, f.wallet);
  assert.equal(await interrupted(() => {}), false);
  assert.equal((await f.wallet.loadWallet()).value.balance, 11);
  assert.equal((await f.service.read()).pending.length, 1);
  assert.equal(await createWeightRecovery(f.make(),f.wallet)(()=>assert.fail('duplicate')),true);
  const { state, balance }=(await f.wallet.loadWallet()).value;
  assert.equal(balance,11);
  assert.equal(state.ledger[0].grant.localDay,day);
  assert.deepEqual((await f.service.read()).pending,[]);
});

test('only allowlisted fields from a pending record reach the wallet', async () => {
  const f = fixture();
  const log = { localDay: day, occurredAt: new Date(day + 'T12:00:00').toISOString(), value: 81234 };
  f.values.set('@chebufit/measurements/real', JSON.stringify({ schemaVersion: 1, readings: [], pending: [log] }));
  const events = [];
  const recovery = createWeightRecovery(f.service, {
    processRewardEvents: (make, options) => f.wallet.processRewardEvents(snapshot => {
      events.push(...make(snapshot));
      return events;
    }, options),
  });
  assert.equal(await recovery(() => {}), true);
  assert.equal(events.length, 2);
  for (const event of events) {
    assert.equal('value' in event, false);
    assert.equal(event.localDay, day);
    assert.equal(event.occurredAt, log.occurredAt);
  }
});

test('duplicate pending days block recovery without overwriting the journal', async () => {
  const f = fixture();
  const log = { localDay: day, occurredAt: new Date(day + 'T12:00:00').toISOString() };
  const raw = JSON.stringify({ schemaVersion: 1, readings: [entry(81234)], pending: [log, log] });
  const key = '@chebufit/measurements/real';
  f.values.set(key, raw);
  assert.equal(await f.run(), false);
  assert.equal(f.values.get(key), raw);
  assert.equal((await f.wallet.loadWallet()).value.balance, 0);
});
