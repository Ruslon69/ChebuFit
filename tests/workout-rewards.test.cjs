'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.join(process.env.CHEBUFIT_BUILD,p));
const w=load('features/workouts/index.js'),r=load('features/rewards/index.js');
const {exerciseCatalog:catalog}=load('application/workouts/exerciseCatalog.js');
const {createKeyValueWorkoutRepository}=load('infrastructure/workouts/KeyValueWorkoutRepository.js');
const {createKeyValueOrangeWalletRepository}=load('infrastructure/rewards/KeyValueOrangeWalletRepository.js');
const {createWorkoutCompletionRewards}=load('application/workouts/WorkoutCompletionRewards.js');
const {rewardWorkoutCompleted}=load('application/rewards/workoutCompletionRewards.js');
const {rewardWaterGoalReached}=load('application/rewards/waterGoalRewards.js');
const {getLocalDateKey}=load('shared/utils/localCalendar.js');
const {rewardFoodEntryAdded}=load('application/rewards/foodEntryRewards.js');
const ok=v=>{assert.equal(v.ok,true,JSON.stringify(v));return v.value;};
const T0='2026-11-05T10:00:00.000Z';let seq=0;
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function completed(id='done',at=T0){return ok(w.parseWorkoutSession({id,name:'Saved workout',status:'completed',startedAt:new Date(Date.parse(at)-60000).toISOString(),completedAt:at,exercises:[{id:'row',exerciseId:'push-up',order:0,trackingType:'reps',plannedSets:[],sets:[{id:'set',order:0,reps:10}]}]}));}
const fact=s=>({sessionId:s.id,completedAt:s.completedAt,localDay:getLocalDateKey(new Date(s.completedAt))});
function fixture(mode='real',live=true){
 const data=new Map(),writes=[],identity='workout-rewards-'+(++seq);let time=T0,failWallet=false,afterWallet=false,cacheOnly=false,failHead=null,ids=0;
 const cache=new Map();
 const port=()=>({getItem:async k=>cache.get(k)??data.get(k)??null,setItem:async(k,v)=>{if(k.endsWith('/head')&&failHead==='before')throw Error('head not committed');if(k.includes('/orange-wallet/')){if(cacheOnly){cache.set(k,v);throw Error('only cached');}if(failWallet)throw Error('disk full');cache.delete(k);}data.set(k,v);writes.push(k);if(k.endsWith('/head')&&failHead==='after')throw Error('head acknowledgement lost');if(afterWallet&&k.includes('/orange-wallet/'))throw Error('ambiguous wallet save');}});
 const storage=port();
 const wallet=(device=storage)=>r.createOrangeWalletService({...createKeyValueOrangeWalletRepository(device,mode),identity:identity+'-wallet'},{now:()=>time});
 const service=(device=storage)=>w.createWorkoutService({...createKeyValueWorkoutRepository(device,'real'),identity:identity+'-workouts'},catalog,{now:()=>time,nextId:()=>identity+'-'+(++ids)});
 const api=service();
 const core=w.createActiveWorkoutController(api,{now:()=>time,nextId:()=>identity+'-'+(++ids)}),bank=wallet(),workflow=createWorkoutCompletionRewards(bank,api),notices=[];
 let delivery;workflow.subscribeNotices(notice=>notices.push(notice));
 const unsubscribe=live?api.subscribeWorkoutCompletions(value=>{delivery=workflow.submit(value);}):()=>{};
 return {data,writes,api,core,bank,wallet,workflow,notices,service,port,unsubscribe,clock:at=>{time=at;},walletFail:value=>{failWallet=value;},walletAfter:value=>{afterWallet=value;},walletCacheOnly:value=>{cacheOnly=value;},headFail:value=>{failHead=value;},dropCache:()=>cache.clear(),settle:()=>delivery,
 async start(){let t=ok(w.createWorkoutTemplate({id:'template-'+(++ids),name:'Plan',createdAt:time}));t=ok(w.addTemplateExercise(t,{id:'exercise',exerciseId:'push-up',plannedSets:[{id:'planned',order:0,targetReps:10}]},time,catalog));ok(await api.saveTemplate(t));return ok(await core.start(core.createStartRequest(t.id)));},
 async record(){const s=core.getSnapshot().session,row=s.exercises[0],slot=s.execution.exercises[0].sets[0];return ok(await core.dispatch({type:'completeSet',exerciseInstanceId:row.id,slotId:slot.id,resultId:'result-'+(++ids),measurements:{reps:10}}));},
 async finish(){const result=await core.dispatch({type:'complete',skipPending:true});if(result.ok)await delivery;return result;},
 async balance(){return ok(await bank.loadWallet()).balance;}};
}
async function inZone(zone,run){const before=process.env.TZ;process.env.TZ=zone;try{return await run();}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}}

test('first completed workout commits 3 + 5 + 10 in one wallet save and one celebration',async()=>{
 const f=fixture('developmentDemo');assert.equal(await f.balance(),248);const before=f.writes.length;
 assert.deepEqual(await f.workflow.submit(fact(completed())),{status:'processed',amount:18});
 assert.equal(await f.balance(),266);assert.equal(f.writes.length-before,1);
 const ledger=ok(await f.bank.loadWallet()).state.ledger;assert.deepEqual(ledger.map(e=>[e.grant.eventType,e.grant.amount]),[['workoutCompleted',3],['activeDayQualified',5],['welcomeReward',10]]);
 assert.deepEqual(f.notices,[{id:'workout:done',amount:18,includesWelcome:true,kind:'celebration'}]);
});
test('food or water active-day/welcome grants are shared; workout adds only 3',async()=>{
 for(const producer of ['food','water']){const f=fixture(),context={localDay:getLocalDateKey(new Date(T0)),occurredAt:T0};
  if(producer==='water')ok(await rewardWaterGoalReached(f.bank,context));else ok(await rewardFoodEntryAdded(f.bank,{entryId:'food'},context));
  const before=await f.balance();assert.deepEqual(await f.workflow.submit(fact(completed())),{status:'processed',amount:3});assert.equal(await f.balance(),before+3);assert.equal(f.notices[0].kind,'micro');
 }
});
test('multiple completed workouts on one day cannot multiply the workout or active-day reward',async()=>{
 const f=fixture();await f.workflow.submit(fact(completed('one')));const writes=f.writes.length;
 assert.deepEqual(await f.workflow.submit(fact(completed('two'))),{status:'processed',amount:0});assert.equal(await f.balance(),18);assert.equal(f.writes.length,writes+1,'confirm the unchanged wallet before acknowledging the new fact');assert.equal(f.notices.length,1);
});
test('next local day earns 3 + 5 without another welcome',async()=>{
 const f=fixture();await f.workflow.submit(fact(completed('one')));f.clock('2026-11-06T10:00:00.000Z');
 assert.deepEqual(await f.workflow.submit(fact(completed('two','2026-11-06T10:00:00.000Z'))),{status:'processed',amount:8});assert.equal(await f.balance(),26);
});
test('concurrent duplicate delivery shares one promise, write and notice',async()=>{
 const f=fixture(),s=completed(),a=f.workflow.submit(fact(s)),b=f.workflow.submit(fact(s));assert.equal(a,b);await Promise.all([a,b]);
 assert.equal(f.writes.length,1);assert.equal(f.notices.length,1);assert.equal(await f.balance(),18);
 assert.deepEqual(await f.workflow.submit(fact(s)),{status:'processed',amount:0});assert.equal(f.writes.length,1);
});
test('fresh workflow and wallet instances replay a rewarded completion without grants or feedback',async()=>{
 const f=fixture();await f.workflow.submit(fact(completed()));const writes=f.writes.length,next=createWorkoutCompletionRewards(f.wallet(),f.api),notices=[];next.subscribeNotices(n=>notices.push(n));
 assert.deepEqual(await next.submit(fact(completed())),{status:'processed',amount:0});assert.equal(f.writes.length,writes+1,'confirm the unchanged ledger on replay');assert.deepEqual(notices,[]);assert.equal(await f.balance(),18);
});
test('a relabeled rewarded source cannot grant a new active day',async()=>{
 const f=fixture();ok(await rewardWorkoutCompleted(f.bank,{sessionId:'same',completedAt:T0,localDay:'2026-11-05'}));const before=await f.balance();
 const replay=ok(await rewardWorkoutCompleted(f.bank,{sessionId:'same',completedAt:'2026-11-06T10:00:00.000Z',localDay:'2026-11-06'}));assert.equal(replay.amount,0);assert.equal(await f.balance(),before);
});
test('malformed completion facts never touch the wallet',async()=>{
 const f=fixture(),s=fact(completed());
 for(const value of [null,{...s,completedAt:'bad'}, {...s,localDay:'2026-02-30'}, {...s,sessionId:''}, {...s,unexpected:true}])assert.deepEqual(await f.workflow.submit(value),{status:'ignored'});
 assert.equal(f.data.size,0);assert.equal(f.writes.length,0);assert.deepEqual(f.notices,[]);
});
test('start, recording, timer commands, cancellation, reads and restore never reward',async()=>{
 const f=fixture();await f.start();await f.record();await f.core.dispatch({type:'skipRest',timerId:f.core.getSnapshot().session.execution.timer.id});
 const token=ok(f.core.requestCancellation());ok(await f.core.confirmCancellation(token.id));ok(await f.api.listWorkoutHistory());ok(await f.core.restore());await flush();
 assert.ok(![...f.data.keys()].some(k=>k.includes('/orange-wallet/')));assert.deepEqual(f.notices,[]);
});
test('live completion is observed only after its saved transition, preserving workout history',async()=>{
 const f=fixture();await f.start();await f.record();const done=ok(await f.finish());assert.equal(done.status,'completed');assert.equal(await f.balance(),18);
 const raw=JSON.stringify(ok(await f.api.loadSession(done.id)));await f.workflow.submit(fact(done));await f.workflow.retry(done.id);assert.equal(JSON.stringify(ok(await f.api.loadSession(done.id))),raw);
 const ledger=ok(await f.bank.loadWallet()).state.ledger;assert.ok(ledger.every(e=>e.grant.sourceId===done.id||e.grant.eventType==='welcomeReward'));
});
test('failed completion save grants nothing; successful retry awards once',async()=>{
 const f=fixture();await f.start();await f.record();const execute=f.api.executeActiveWorkout;f.api.executeActiveWorkout=async()=>w.failure('storageUnavailable');
 assert.equal((await f.finish()).ok,false);await flush();assert.equal(f.core.getSnapshot().session.status,'inProgress');assert.ok(![...f.data.keys()].some(k=>k.includes('/orange-wallet/')));
 f.api.executeActiveWorkout=execute;ok(await f.core.retryPending());await f.settle();assert.equal(await f.balance(),18);assert.equal(f.notices.length,1);
});
test('uncertain workout writes block completion and never fabricate a confirmed reward',async()=>{
 const f=fixture();await f.start();await f.record();f.api.executeActiveWorkout=async()=>w.failure('writeUncertain');assert.equal((await f.finish()).error,'writeUncertain');await flush();
 assert.equal(f.core.getSnapshot().blocked,true);assert.ok(![...f.data.keys()].some(k=>k.includes('/orange-wallet/')));
});
test('wallet failure preserves the completed workout, exposes retry and never re-completes it',async()=>{
 const f=fixture();await f.start();await f.record();f.walletFail(true);const done=ok(await f.finish());assert.equal(done.status,'completed');assert.deepEqual(f.workflow.getSnapshot().failed,[done.id]);assert.deepEqual(f.notices,[]);
 const before=JSON.stringify(ok(await f.api.loadSession(done.id)));f.walletFail(false);assert.deepEqual(await f.workflow.retry(done.id),{status:'processed',amount:18});
 assert.equal(JSON.stringify(ok(await f.api.loadSession(done.id))),before);assert.equal(await f.balance(),18);assert.deepEqual(f.workflow.getSnapshot().failed,[]);assert.equal(f.notices.length,1);
});
test('reward retry retains the original completion local day even after the next midnight',async()=>{
 const f=fixture(),s=completed('midnight','2026-11-05T19:59:59.000Z');f.walletFail(true);
 const before=process.env.TZ;process.env.TZ='Asia/Tbilisi';try{assert.equal((await f.workflow.submit(fact(s))).status,'failed');f.clock('2026-11-06T10:00:00.000Z');f.walletFail(false);await f.workflow.retry(s.id);}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}
 const ledger=ok(await f.bank.loadWallet()).state.ledger;assert.ok(ledger.every(e=>e.grant.localDay==='2026-11-05'));
});
test('completion uses its completion day rather than the workout start day',async()=>{
 const f=fixture(),s=completed('cross-midnight','2026-11-05T20:00:01.000Z');const before=process.env.TZ;process.env.TZ='Asia/Tbilisi';try{await f.workflow.submit(fact(s));}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}
 assert.ok(ok(await f.bank.loadWallet()).state.ledger.every(e=>e.grant.localDay==='2026-11-06'));
});
test('ambiguous wallet save is resolved by retry without another credit or false increment notice',async()=>{
 const f=fixture();f.walletAfter(true);assert.equal((await f.workflow.submit(fact(completed()))).status,'failed');const writes=f.writes.length;assert.equal(await f.balance(),18);
 let published;f.bank.subscribe(wallet=>published=wallet.balance);f.walletAfter(false);assert.deepEqual(await f.workflow.retry('done'),{status:'processed',amount:0});assert.equal(f.writes.length,writes+1,'re-persist the same ledger to confirm durability');assert.equal(published,18);assert.deepEqual(f.notices,[]);
});
test('corrupt and unsupported wallets are preserved byte-for-byte with no notice',async()=>{
 for(const raw of ['{broken',JSON.stringify({schemaVersion:2})]){const f=fixture();f.data.set('@chebufit/orange-wallet/real',raw);const before=JSON.stringify([...f.data]);assert.equal((await f.workflow.submit(fact(completed()))).status,'failed');assert.equal(JSON.stringify([...f.data]),before);assert.equal(f.writes.length,0);assert.deepEqual(f.notices,[]);}
});
test('recovery ignores previously saved historical completions without a delivery fact',async()=>{
 const f=fixture();ok(await f.api.saveSession(completed()));const before=JSON.stringify([...f.data]);
 ok(await f.core.restore());await f.workflow.recover();ok(await f.api.listWorkoutHistory());await f.workflow.recover();
 assert.equal(JSON.stringify([...f.data]),before);assert.deepEqual(f.notices,[]);
});
test('observer and notice listener errors cannot turn confirmed workout/reward saves into failures',async()=>{
 const f=fixture();f.workflow.subscribe(()=>{throw Error('UI observer');});f.workflow.subscribeNotices(()=>{throw Error('toast observer');});assert.deepEqual(await f.workflow.submit(fact(completed())),{status:'processed',amount:18});assert.equal(await f.balance(),18);assert.deepEqual(f.workflow.getSnapshot().failed,[]);
});

async function pendingFixture(mode='real') {
 const f=fixture(mode,false);await f.start();await f.record();
 const done=ok(await f.finish()),[queued]=ok(await f.api.listPendingWorkoutCompletions());
 assert.deepEqual(queued,fact(done));return {...f,done,queued};
}
const walletKey='@chebufit/orange-wallet/real',headKey='@chebufit/workouts/real/head';
const rawSnapshot=f=>JSON.parse(f.data.get('@chebufit/workouts/real/'+JSON.parse(f.data.get(headKey)).slot));
const restart=f=>{f.unsubscribe();f.dropCache();const device=f.port(),api=f.service(device),bank=f.wallet(device),workflow=createWorkoutCompletionRewards(bank,api),notices=[];workflow.subscribeNotices(n=>notices.push(n));return {api,bank,workflow,notices};};

test('restart after workout commit but before wallet delivery processes only the persisted fact',async()=>{
 const f=await pendingFixture();assert.equal(f.data.has(walletKey),false);
 ok(await f.api.saveSession(completed('legacy')));
 const history=ok(await f.api.listSessionHistory()),fresh=restart(f);
 await fresh.workflow.recover();assert.equal(ok(await fresh.bank.loadWallet()).balance,18);
 assert.equal(fresh.notices.length,1);assert.equal(fresh.notices[0].id,'workout:'+f.done.id);
 assert.deepEqual(ok(await fresh.api.listPendingWorkoutCompletions()),[]);assert.deepEqual(ok(await fresh.api.listSessionHistory()),history);
 assert.equal(Object.hasOwn(rawSnapshot(f),'pendingCompletions'),false,'empty optional queue is omitted');
 const writes=f.writes.length;await fresh.workflow.recover();assert.equal(f.writes.length,writes);assert.equal(fresh.notices.length,1);
});
test('staged completion with uncommitted head never reaches the wallet after restart',async()=>{
 const f=fixture();const active=await f.start();await f.record();f.headFail('before');
 assert.equal((await f.finish()).error,'storageUnavailable');assert.equal(f.data.has(walletKey),false);f.headFail(null);
 const fresh=restart(f);await fresh.workflow.recover();assert.equal(f.data.has(walletKey),false);
 assert.equal(ok(await fresh.api.loadSession(active.id)).status,'inProgress');assert.deepEqual(ok(await fresh.api.listPendingWorkoutCompletions()),[]);
});
test('lost acknowledgement of committed workout head is recovered only after a fresh storage read',async()=>{
 const f=fixture();const active=await f.start();await f.record();f.headFail('after');
 assert.equal((await f.finish()).error,'writeUncertain');assert.equal(f.data.has(walletKey),false);f.headFail(null);
 assert.equal((await f.api.listPendingWorkoutCompletions()).error,'writeUncertain');
 const fresh=restart(f);assert.equal(ok(await fresh.api.loadSession(active.id)).status,'completed');
 await fresh.workflow.recover();assert.equal(ok(await fresh.bank.loadWallet()).balance,18);assert.equal(fresh.notices.length,1);
});
test('restart after wallet commit and before acknowledgement leaves ledger unchanged and emits no new notice',async()=>{
 const f=await pendingFixture();ok(await rewardWorkoutCompleted(f.bank,f.queued));const ledger=f.data.get(walletKey);
 const fresh=restart(f);await fresh.workflow.recover();assert.equal(f.data.get(walletKey),ledger);
 assert.deepEqual(fresh.notices,[]);assert.deepEqual(ok(await fresh.api.listPendingWorkoutCompletions()),[]);
 assert.deepEqual(ok(await fresh.api.loadSession(f.done.id)),f.done);
});
test('acknowledgement failure keeps confirmed credits and the next in-process recovery only acknowledges',async()=>{
 const f=await pendingFixture();const ack=f.api.acknowledgeWorkoutCompletion;
 f.api.acknowledgeWorkoutCompletion=async()=>w.failure('storageUnavailable');
 await f.workflow.recover();const walletWrites=f.writes.filter(k=>k===walletKey).length;
 assert.equal(await f.balance(),18);assert.equal(f.notices.length,1);assert.deepEqual(f.workflow.getSnapshot().failed,[]);
 assert.deepEqual(ok(await f.api.listPendingWorkoutCompletions()),[f.queued]);
 f.api.acknowledgeWorkoutCompletion=ack;await f.workflow.recover();assert.equal(f.notices.length,1);
 assert.equal(f.writes.filter(k=>k===walletKey).length,walletWrites);assert.deepEqual(ok(await f.api.listPendingWorkoutCompletions()),[]);
});
test('ambiguous acknowledgement head can be recovered without double credit or lost history',async()=>{
 const f=await pendingFixture();f.headFail('after');await f.workflow.recover();f.headFail(null);
 assert.equal(await f.balance(),18);assert.equal((await f.api.listPendingWorkoutCompletions()).error,'writeUncertain');
 const fresh=restart(f);await fresh.workflow.recover();assert.equal(ok(await fresh.bank.loadWallet()).balance,18);
 assert.deepEqual(fresh.notices,[]);assert.deepEqual(ok(await fresh.api.loadSession(f.done.id)),f.done);
});
test('cached but undurable wallet credits never retire a workout fact',async()=>{
 const f=await pendingFixture();f.walletCacheOnly(true);await f.workflow.recover();
 assert.equal(f.data.has(walletKey),false);assert.equal(await f.balance(),18,'native cache can already show the proposed wallet');
 await f.workflow.recover();assert.deepEqual(ok(await f.api.listPendingWorkoutCompletions()),[f.queued]);assert.deepEqual(f.notices,[]);
 f.walletCacheOnly(false);const fresh=restart(f);await fresh.workflow.recover();assert.equal(ok(await fresh.bank.loadWallet()).balance,18);
 assert.deepEqual(ok(await fresh.api.listPendingWorkoutCompletions()),[]);assert.equal(fresh.notices.length,1);
});
test('successful cache-only replay retry explicitly persists the existing ledger before acknowledgement',async()=>{
 const f=await pendingFixture();f.walletCacheOnly(true);await f.workflow.recover();assert.equal(f.data.has(walletKey),false);
 f.walletCacheOnly(false);assert.deepEqual(await f.workflow.retry(f.done.id),{status:'processed',amount:0});
 assert.ok(f.data.get(walletKey));assert.equal(await f.balance(),18);assert.deepEqual(f.notices,[]);
 assert.deepEqual(ok(await f.api.listPendingWorkoutCompletions()),[]);
});
test('original local day survives failed workout write, timezone change and cold restart',async()=>{
 const f=fixture('real',false);await f.start();await f.record();f.clock('2026-11-05T20:00:01.000Z');f.headFail('before');
 await inZone('Asia/Tbilisi',async()=>assert.equal((await f.finish()).error,'storageUnavailable'));
 f.headFail(null);f.clock('2026-11-06T12:00:00.000Z');
 await inZone('America/New_York',async()=>{
  const done=ok(await f.core.retryPending()),[queued]=ok(await f.api.listPendingWorkoutCompletions());
  assert.equal(done.completedAt,'2026-11-05T20:00:01.000Z');assert.equal(queued.localDay,'2026-11-06');
  const fresh=restart(f);await fresh.workflow.recover();assert.ok(ok(await fresh.bank.loadWallet()).state.ledger.every(e=>e.grant.localDay==='2026-11-06'));
 });
});
test('invalid or mismatched durable facts fail validation without altering the committed workout snapshot',async()=>{
 const f=await pendingFixture(),snapshot=rawSnapshot(f),before=JSON.stringify([...f.data]);
 for(const invalid of [[f.queued,f.queued],[{...f.queued,sessionId:'missing'}],[{...f.queued,localDay:'2026-02-30'}],[{...f.queued,completedAt:'2026-11-06T10:00:00.000Z'}],null]){
  assert.equal(w.decodeWorkoutState({...snapshot,pendingCompletions:invalid},'real').error,'corruptData');
 }
 assert.equal((await f.api.acknowledgeWorkoutCompletion({...f.queued,localDay:'2026-11-09'})).error,'conflict');assert.equal(JSON.stringify([...f.data]),before);
});
test('acknowledging one completion preserves a concurrently committed fact and does not reload history observers',async()=>{
 const f=await pendingFixture();await f.start();await f.record();let notifications=0;f.api.subscribe(()=>notifications++);
 const [cleared,finished]=await Promise.all([f.api.acknowledgeWorkoutCompletion(f.queued),f.finish()]);ok(cleared);
 const next=ok(finished);assert.deepEqual(ok(await f.api.listPendingWorkoutCompletions()),[fact(next)]);
 assert.equal(notifications,1);assert.deepEqual(ok(await f.api.loadSession(f.done.id)),f.done);
});
test('overlapping recovery requests share one read; read error is retryable without wallet writes',async()=>{
 const f=await pendingFixture();let calls=0,fail=true;const read=f.api.listPendingWorkoutCompletions;
 f.api.listPendingWorkoutCompletions=async()=>{calls++;return fail?w.failure('storageUnavailable'):read();};
 const a=f.workflow.recover(),b=f.workflow.recover();assert.equal(a,b);await a;
 assert.equal(calls,1);assert.equal(f.workflow.getSnapshot().recoveryFailed,true);assert.equal(f.data.has(walletKey),false);
 fail=false;await f.workflow.recover();assert.equal(f.workflow.getSnapshot().recoveryFailed,false);assert.equal(await f.balance(),18);
});
