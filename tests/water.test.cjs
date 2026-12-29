const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const root = process.env.CHEBUFIT_BUILD;
const { createWaterService, createInitialWaterState, decodeWaterState, changeWater } = require(path.join(root, 'features/water/index.js'));
const { createKeyValueWaterRepository } = require(path.join(root, 'infrastructure/water/KeyValueWaterRepository.js'));
const { createOrangeWalletService, createOrangeRewardNotice } = require(path.join(root, 'features/rewards/index.js'));
const { createKeyValueOrangeWalletRepository } = require(process.env.CHEBUFIT_WALLET_ADAPTER_BUILD);
const { createWaterGoalRewardRecovery, rewardWaterGoalReached } = require(path.join(root, 'application/rewards/waterGoalRewards.js'));
const { getLocalDateKey, isLocalDateKey } = require(path.join(root, 'shared/utils/localCalendar.js'));
const { createTodayFormatters } = require(path.join(root, 'features/today/model/messages.js'));
const day = '2026-10-18', nextDay = '2026-10-19', now = '2026-10-18T23:30:00-03:00';
const ok = result => { assert.equal(result.ok, true, JSON.stringify(result)); return result.value; };
let fixtureId = 0;
function fixture(mode = 'real') {
  const data = new Map(), identity = 'test-water-'+(++fixtureId); let failRead = false, failWrite = false, writes = 0;
  const storage = {
    async getItem(key) { if (failRead) throw Error('read'); return data.get(key) ?? null; },
    async setItem(key, value) { if (failWrite) throw Error('write'); writes++; data.set(key, value); },
  };
  const repository = () => ({ ...createKeyValueWaterRepository(storage, mode), identity });
  const service = () => createWaterService(repository(), { now: () => now, allowDevelopmentReset: true });
  return { service, repository, data, storage, key: `@chebufit/water/${mode}`, failRead: value => { failRead = value; }, failWrite: value => { failWrite = value; }, get writes() { return writes; } };
}

test('A/C: new real day persists zero and the 2500 ml goal, no crossing on read', async () => {
  const f = fixture();
  assert.equal(ok(await f.service().getDefaultGoal()), 2500);
  const record = ok(await f.service().getDay(day));
  assert.deepEqual(record, { localDate: day, consumedMl: 0, goalMl: 2500, createdAt: now, updatedAt: now });
  assert.equal(Object.hasOwn(record, 'crossedGoal'), false);
  assert.equal(JSON.parse(f.data.get(f.key)).schemaVersion, 1);
});
test('B: demo opening is explicitly marked, applied once to one day, never fabricates history', async () => {
  const f = fixture('developmentDemo'), service = f.service();
  assert.equal(ok(await service.getDay(day)).consumedMl, 1500);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 1500);
  assert.equal(ok(await service.getDay(nextDay)).consumedMl, 0);
  const state = ok(await f.repository().load());
  assert.deepEqual(state.demoSeed, { amountMl: 1500, localDate: day });
  assert.equal(state.dailyRecords.length, 2);
  assert.equal(ok(await service.getHistory('2026-10-01', '2026-10-17')).length, 0);
});
test('D/E/F: sequential +250 writes survive repository/service reload', async () => {
  const f = fixture();
  assert.equal(ok(await f.service().addWater(250, day)).record.consumedMl, 250);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 250);
  assert.equal(ok(await f.service().addWater(250, day)).record.consumedMl, 500);
  assert.equal(ok(await f.repository().load()).dailyRecords[0].consumedMl, 500);
});
test('G: concurrent adds across service instances preserve every update and one goal crossing', async () => {
  const f = fixture();
  const results = await Promise.all(Array.from({ length: 20 }, () => f.service().addWater(250, day)));
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 5000);
  assert.equal(results.filter(result => ok(result).crossedGoal).length, 1);
  assert.deepEqual(results.map(result => ok(result).record.consumedMl), Array.from({ length: 20 }, (_, i) => (i+1)*250));
});
test('H/I/O/P/Q: 2250 → 2500 crosses once; 2500 → 2750 → 3000 stays valid, reads never emit facts', async () => {
  const f = fixture(), service = f.service();
  assert.equal(ok(await service.addWater(2250, day)).crossedGoal, false);
  assert.equal(ok(await service.addWater(250, day)).crossedGoal, true);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 2500);
  const above = ok(await service.addWater(250, day));
  assert.equal(above.record.consumedMl, 2750); assert.equal(above.crossedGoal, false);
  const more = ok(await service.addWater(250, day));
  assert.equal(more.record.consumedMl, 3000); assert.equal(more.crossedGoal, false);
});
test('K/L/M: zero, negative, fractional, nonfinite and unsafe adds/removes are rejected without writing', async () => {
  const f = fixture(); ok(await f.service().getDay(day)); const writes = f.writes;
  for (const amount of [-250, 0, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER+1]) {
    assert.deepEqual(await f.service().addWater(amount, day), { ok: false, error: 'invalidAmount' });
    assert.deepEqual(await f.service().removeWater(amount, day), { ok: false, error: 'invalidAmount' });
  }
  assert.equal(f.writes, writes);
});
test('N: corrections persist, clamp to zero, and do not emit goal crossings', async () => {
  const f = fixture(); ok(await f.service().addWater(2750, day));
  const corrected = ok(await f.service().removeWater(750, day));
  assert.equal(corrected.record.consumedMl, 2000); assert.equal(corrected.crossedGoal, false);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 2000);
  assert.equal(ok(await f.service().removeWater(5000, day)).record.consumedMl, 0);
});
test('R: the committed crossing triggers delivery; correction and same-day re-cross cannot farm rewards', async () => {
  const f = fixture(), water = f.service();
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), { now: () => now });
  const recover = createWaterGoalRewardRecovery(water, wallet);
  const notices = [];
  let delivery;
  const unsubscribe = water.subscribeToGoalCrossings(() => { delivery = recover(notice => notices.push(notice)); });
  const add = async (amount, localDate = day) => {
    delivery = undefined;
    const changed = ok(await f.service().addWater(amount, localDate));
    assert.equal(Boolean(delivery), changed.crossedGoal);
    if (delivery) assert.equal(await delivery, true);
  };
  await add(2250);
  assert.equal(ok(await wallet.loadWallet()).balance, 248);
  await add(250);
  assert.deepEqual(notices.map(notice => [notice.amount, notice.kind]), [[17, 'celebration']]);
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  await add(250);
  ok(await water.removeWater(750, day));
  await add(250);
  await add(250);
  assert.equal(notices.length, 1);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 2500);
  assert.deepEqual(ok(await water.listPendingGoalCrossings()), []);
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  await add(2500, nextDay);
  assert.deepEqual(notices.map(notice => notice.amount), [17, 7]);
  unsubscribe();
});

test('restart delivers an uncredited goal on its original local day after a correction', async () => {
  const f = fixture(), water = f.service();
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), { now: () => now });
  const recover = createWaterGoalRewardRecovery(water, { processRewardEvents: async () => ({ ok: false, error: 'storageUnavailable' }) });
  const notices = [];
  ok(await water.addWater(2500, day));
  assert.equal(await recover(notice => notices.push(notice)), false);
  assert.deepEqual(notices, []);
  ok(await water.removeWater(250, day));
  assert.deepEqual(JSON.parse(f.data.get(f.key)).pendingGoalCrossings, [{ localDay: day, occurredAt: now }]);
  const restarted = createWaterGoalRewardRecovery(f.service(), wallet);
  assert.equal(await restarted(notice => notices.push(notice)), true);
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  assert.equal(notices[0].amount, 17);
  assert.equal(ok(await f.service().getDay(day)).consumedMl, 2250);
  assert.deepEqual(ok(await f.service().listPendingGoalCrossings()), []);
  assert.ok(ok(await wallet.loadWallet()).state.ledger.every(entry => entry.grant.localDay === day));
});

test('a legacy day above its goal does not synthesize a reward during recovery', async () => {
  const f = fixture(), water = f.service();
  const record = ok(await water.getDay(day));
  const legacy = JSON.stringify({ ...createInitialWaterState('real'), dailyRecords: [{ ...record, consumedMl: 2750 }] });
  f.data.set(f.key, legacy);
  let attempts = 0;
  const recover = createWaterGoalRewardRecovery(water, { processRewardEvents: async () => { attempts++; } });
  assert.equal(await recover(() => {}), true);
  assert.equal(attempts, 0);
  assert.equal(f.data.get(f.key), legacy);
});

test('restart confirms an existing wallet credit and retries only the unfinished acknowledgement', async () => {
  const f = fixture(), water = f.service();
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), { now: () => now });
  ok(await water.addWater(2500, day));
  const notices = [];
  const interrupted = createWaterGoalRewardRecovery({
    listPendingGoalCrossings: water.listPendingGoalCrossings,
    acknowledgeGoalCrossing: async () => ({ ok: false, error: 'storageUnavailable' }),
  }, wallet);
  assert.equal(await interrupted(notice => notices.push(notice)), false);
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  const before = ok(await wallet.loadWallet()).state;
  const restarted = createWaterGoalRewardRecovery(f.service(), wallet);
  assert.equal(await restarted(notice => notices.push(notice)), true);
  assert.deepEqual(ok(await wallet.loadWallet()).state, before);
  assert.deepEqual(notices.map(notice => notice.amount), [17]);
  assert.deepEqual(ok(await f.service().listPendingGoalCrossings()), []);
});

test('a cached crossing from a rejected water write cannot trigger a wallet write before confirmation', async () => {
  const f = fixture();
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), { now: () => now });
  const repository = f.repository();
  let rejectSave = true;
  const water = createWaterService({
    ...repository,
    async save(state) {
      if (!rejectSave) return repository.save(state);
      f.data.set(f.key, JSON.stringify(state));
      return { ok: false, error: 'storageUnavailable' };
    },
  }, { now: () => now });
  let published = 0;
  const unsubscribe = water.subscribeToGoalCrossings(() => { published++; });
  assert.equal((await water.addWater(2500, day)).ok, false);
  assert.equal(published, 0);
  const recover = createWaterGoalRewardRecovery(water, wallet);
  assert.equal(await recover(() => assert.fail('No notice for an unconfirmed water write')), false);
  assert.equal(ok(await wallet.loadWallet()).balance, 248);
  rejectSave = false;
  assert.equal(await recover(() => {}), true);
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  assert.deepEqual(ok(await water.listPendingGoalCrossings()), []);
  unsubscribe();
});

test('a cached wallet credit from a rejected write leaves the crossing pending until confirmed', async () => {
  const f = fixture(), water = f.service();
  const cache = new Map();
  let rejectWalletWrites = true;
  const wallet = createOrangeWalletService(createKeyValueOrangeWalletRepository({
    async getItem(key) { return cache.get(key) ?? f.storage.getItem(key); },
    async setItem(key, value) {
      cache.set(key, value);
      if (rejectWalletWrites) throw Error('Native wallet write failed');
      await f.storage.setItem(key, value);
    },
  }, 'developmentDemo'), { now: () => now });
  ok(await water.addWater(2500, day));
  const recover = createWaterGoalRewardRecovery(water, wallet), notices = [];
  assert.equal(await recover(notice => notices.push(notice)), false);
  assert.equal(await recover(notice => notices.push(notice)), false);
  assert.equal(ok(await water.listPendingGoalCrossings()).length, 1);
  assert.equal(ok(await createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage, 'developmentDemo'), { now: () => now }).loadWallet()).balance, 248);
  rejectWalletWrites = false;
  assert.equal(await recover(notice => notices.push(notice)), true);
  assert.deepEqual(notices, []);
  cache.clear();
  assert.equal(ok(await wallet.loadWallet()).balance, 265);
  assert.deepEqual(ok(await water.listPendingGoalCrossings()), []);
});
test('S/T/U/V: new local days start zero, preserve history and snapshot current default goal', async () => {
  const f = fixture(), service = f.service();
  ok(await service.addWater(2750, day));
  assert.equal(ok(await service.setDefaultGoal(3000)), 3000);
  assert.equal(ok(await f.service().getDefaultGoal()), 3000);
  assert.equal(ok(await service.getDay(day)).goalMl, 2500);
  assert.deepEqual(ok(await service.getDay(nextDay)), { localDate: nextDay, consumedMl: 0, goalMl: 3000, createdAt: now, updatedAt: now });
  const history = ok(await service.getHistory(day, nextDay));
  assert.deepEqual(history.map(r => [r.localDate, r.consumedMl, r.goalMl]), [[day,2750,2500],[nextDay,0,3000]]);
  assert.equal(ok(await service.getHistory(day, day)).length, 1);
  assert.equal(ok(await service.getHistory('2026-10-01', '2026-10-07')).length, 0, 'history reads do not fabricate empty days');
});
test('W/X: corrupt JSON and incompatible schemas are preserved, never silently reset', async () => {
  const f = fixture();
  for (const [raw, error] of [['broken', 'corruptData'], ['null','corruptData'], [JSON.stringify({schemaVersion:2}), 'unsupportedSchema']]) {
    f.data.set(f.key, raw);
    assert.deepEqual(await f.service().getDay(day), { ok:false,error });
    assert.deepEqual(await f.service().addWater(250, day), { ok:false,error });
    assert.equal(f.data.get(f.key),raw);
  }
});
test('schema rejects negative/fractional quantities, invalid goals/dates/metadata, duplicates, and seed/mode confusion', async () => {
  const f = fixture(); ok(await f.service().getDay(day)); const baseline = JSON.parse(f.data.get(f.key));
  const corruptions = [
    s => {s.dailyRecords[0].consumedMl=-1;}, s => {s.dailyRecords[0].consumedMl=2.5;},
    s => {s.dailyRecords[0].consumedMl=Number.MAX_SAFE_INTEGER+1;}, s => {s.dailyRecords[0].goalMl=0;},
    s => {s.defaultGoalMl=2.5;}, s => {s.defaultGoalMl=-10;}, s => {s.dailyRecords[0].localDate='2026-02-30';},
    s => {s.dailyRecords[0].createdAt='bad';}, s => {s.dailyRecords[0].updatedAt='2000-01-01T00:00:00Z';},
    s => {s.dailyRecords.push(s.dailyRecords[0]);}, s => {s.mode='developmentDemo';},
    s => {s.demoSeed={amountMl:1500,localDate:day};},
    s => {s.pendingGoalCrossings=null;},
    s => {s.pendingGoalCrossings=[{localDay:nextDay,occurredAt:now}];},
    s => {s.pendingGoalCrossings=[{localDay:day,occurredAt:'invalid'}];},
    s => {s.pendingGoalCrossings=Array(2).fill({localDay:day,occurredAt:now});},
  ];
  for (const corrupt of corruptions) {
    const value = structuredClone(baseline);corrupt(value);
    assert.equal(decodeWaterState(value,'real').ok,false);
    f.data.set(f.key,JSON.stringify(value));assert.equal((await f.service().getDay(day)).ok,false);
  }
});
test('invalid goals/dates/ranges are rejected without writes; day identity is explicit across UTC/year boundaries', async () => {
  const f = fixture();
  for (const goal of [-1,0,2.5,Infinity]) assert.equal((await f.service().setDefaultGoal(goal)).error,'invalidGoal');
  for (const invalid of ['2026-02-30','2026-13-01','2026-1-1','0000-01-01']) assert.equal((await f.service().getDay(invalid)).error,'invalidLocalDate');
  assert.equal((await f.service().getHistory(nextDay,day)).error,'invalidLocalDate');assert.equal(f.writes,0);
  assert.equal(isLocalDateKey('2028-02-29'),true);assert.equal(isLocalDateKey('2027-02-29'),false);
  assert.equal(getLocalDateKey(new Date(2026,9,18,0,1)),day);
  assert.equal(ok(await f.service().addWater(250,'2026-12-31')).record.localDate,'2026-12-31');
  assert.equal(ok(await f.service().getDay('2027-01-01')).consumedMl,0);
});
test('failure publishes no unsaved amount/crossing; retry queue recovers and invalid state is never replaced', async () => {
  const f = fixture(), service = f.service();ok(await service.addWater(2250,day));
  const published=[],unsubscribe=service.subscribe(r=>published.push(r));f.failWrite(true);
  assert.deepEqual(await service.addWater(250,day),{ok:false,error:'storageUnavailable'});assert.deepEqual(published,[]);
  f.failWrite(false);assert.equal(ok(await f.service().getDay(day)).consumedMl,2250);
  assert.equal(ok(await service.addWater(250,day)).crossedGoal,true);unsubscribe();
  f.failRead(true);assert.equal((await service.addWater(250,day)).error,'storageUnavailable');f.failRead(false);
  assert.equal(ok(await service.getDay(day)).consumedMl,2500);
});
test('safe-integer overflow and backwards clocks do not corrupt water state', async () => {
  const f = fixture();ok(await f.service().addWater(Number.MAX_SAFE_INTEGER,day));
  assert.equal((await f.service().addWater(1,day)).error,'amountOverflow');
  assert.equal(ok(await f.service().getDay(day)).consumedMl,Number.MAX_SAFE_INTEGER);
  const record={localDate:day,consumedMl:250,goalMl:2500,createdAt:now,updatedAt:now};
  assert.equal(ok(changeWater(record,250,'add','2000-01-01T00:00:00Z')).record.updatedAt,now);
});
test('development reset is isolated and explicit; normal reads never reseed a corrected demo day', async () => {
  const f = fixture('developmentDemo');ok(await f.service().getDay(day));ok(await f.service().removeWater(1500,day));
  assert.equal(ok(await f.service().getDay(day)).consumedMl,0);
  ok(await f.service().getDay(nextDay));assert.equal(ok(await f.service().resetForDevelopment(day)).consumedMl,1500);
  assert.equal(ok(await f.service().getHistory(day,nextDay)).length,1);
  assert.equal((await fixture().service().resetForDevelopment(day)).error,'resetDisabled');
  assert.equal((await createWaterService(f.repository(),{now:()=>now}).resetForDevelopment(day)).error,'resetDisabled');
});
test('integer ml persistence and polished Russian liters never store floating-point liters', async () => {
  const f=fixture();ok(await f.service().addWater(2750,day));
  const state=JSON.parse(f.data.get(f.key));assert.equal(Number.isInteger(state.dailyRecords[0].consumedMl),true);
  assert.equal(Object.hasOwn(state.dailyRecords[0],'litres'),false);
  const format=createTodayFormatters('ru');assert.equal(format.number(2750/1000),'2,75');assert.equal(format.number(2500/1000),'2,5');
});

test('correction examples and repeated removal stay nonnegative and survive reload', async () => {
  for (const [from, expected] of [[0,0],[250,0],[1500,1250],[2500,2250],[2750,2500]]) {
    const f=fixture();
    if(from)ok(await f.service().addWater(from,day));
    const correction=ok(await f.service().removeWater(250,day));
    assert.equal(correction.record.consumedMl,expected);assert.equal(correction.crossedGoal,false);
    assert.equal(ok(await f.service().getDay(day)).consumedMl,expected);
    for(let i=0;i<15;i++)ok(await f.service().removeWater(250,day));
    assert.equal(ok(await f.service().getDay(day)).consumedMl,0);
  }
});
test('tracking correction retains all water/active-day/welcome ledger entries unchanged; re-cross is zero and tomorrow remains eligible', async () => {
  const f=fixture(), water=f.service();
  const wallet=createOrangeWalletService(createKeyValueOrangeWalletRepository(f.storage,'developmentDemo'),{now:()=>now});
  ok(await water.addWater(2250,day));assert.equal(ok(await water.addWater(250,day)).crossedGoal,true);
  ok(await rewardWaterGoalReached(wallet,{localDay:day,occurredAt:now}));
  const earned=ok(await wallet.loadWallet());assert.equal(earned.balance,265);
  const ledger=structuredClone(earned.state.ledger);
  assert.deepEqual(ledger.map(e=>e.grant.eventType),['waterGoalCompleted','activeDayQualified','welcomeReward']);
  ok(await water.removeWater(250,day));
  const after=ok(await wallet.loadWallet());assert.equal(after.balance,265);assert.deepEqual(after.state.ledger,ledger);
  assert.equal(ok(await water.addWater(250,day)).crossedGoal,true);
  const repeated=await rewardWaterGoalReached(wallet,{localDay:day,occurredAt:now});
  assert.equal(ok(repeated).amount,0);assert.equal(createOrangeRewardNotice(repeated,'repeat'),null);
  assert.deepEqual(ok(await wallet.loadWallet()).state.ledger,ledger);
  assert.equal(ok(await water.addWater(2500,nextDay)).crossedGoal,true);
  const tomorrow=ok(await rewardWaterGoalReached(wallet,{localDay:nextDay,occurredAt:now}));
  assert.equal(tomorrow.amount,7);assert.deepEqual(tomorrow.wallet.state.ledger.slice(0,3),ledger);
});
test('above-goal corrections preserve full quantities through and below the goal', async () => {
  const f=fixture();ok(await f.service().addWater(3000,day));
  for(const expected of [2750,2500,2250]){
    const result=ok(await f.service().removeWater(250,day));
    assert.equal(result.record.consumedMl,expected);assert.equal(result.crossedGoal,false);
  }
});
test('rapid mixed plus/minus operations across services preserve every accepted operation in order', async () => {
  const f=fixture();ok(await f.service().addWater(1500,day));
  const operations=[250,-250,-250,250,250,...Array.from({length:20},()=>[250,-250]).flat()];
  const requests=operations.map(amount=>amount>0?f.service().addWater(amount,day):f.service().removeWater(-amount,day));
  const results=await Promise.all(requests);let expected=1500;
  for(let i=0;i<operations.length;i++){expected=Math.max(0,expected+operations[i]);assert.equal(ok(results[i]).record.consumedMl,expected);}
  assert.equal(ok(await f.service().getDay(day)).consumedMl,1750);
});
test('failed correction never publishes an unsaved amount and leaves storage unchanged', async () => {
  const f=fixture(),service=f.service();ok(await service.addWater(1500,day));
  const before=f.data.get(f.key),updates=[];const unsubscribe=service.subscribe(r=>updates.push(r));
  f.failWrite(true);assert.equal((await service.removeWater(250,day)).error,'storageUnavailable');
  assert.deepEqual(updates,[]);assert.equal(f.data.get(f.key),before);
  f.failWrite(false);unsubscribe();assert.equal(ok(await f.service().getDay(day)).consumedMl,1500);
});

test('water read and write errors clear on a successful reload without adding another portion', async () => {
  const { waterDisplayResult } = require(path.join(root, 'features/water/model/dailyWater.js'));
  const f = fixture(), service = f.service();
  let ui = waterDisplayResult(null, day, day, 'read');
  assert.equal(ui.issue, 'read');
  const stop = service.subscribe(record => { ui = waterDisplayResult(ui, day, record.localDate, record); });
  ok(await service.addWater(250, day));
  f.failWrite(true);
  assert.equal((await service.addWater(250, day)).ok, false);
  ui = waterDisplayResult(ui, day, day, 'write');
  assert.equal(ui.issue, 'write');
  f.failWrite(false);
  ok(await service.getDay(day));
  assert.equal(ui.issue, null);
  assert.equal(ui.record.consumedMl, 250);
  stop();
});

test('late water results cannot show yesterday’s total or error on the new day', async () => {
  const { waterDisplayResult } = require(path.join(root, 'features/water/model/dailyWater.js'));
  const f = fixture(), service = f.service();
  const old = ok(await service.addWater(250, day)).record;
  const current = ok(await service.getDay(nextDay));
  const ui = waterDisplayResult(null, nextDay, nextDay, current);
  assert.equal(waterDisplayResult(ui, nextDay, day, 'write'), ui);
  assert.equal(waterDisplayResult(ui, nextDay, day, old), ui);
  assert.equal(waterDisplayResult(ui, day, nextDay, 'read').record, null);
});
