'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.join(process.env.CHEBUFIT_BUILD,p)),w=load('features/workouts/index.js');
const {exerciseCatalog:catalog}=load('application/workouts/exerciseCatalog.js');
const {createKeyValueWorkoutRepository}=load('infrastructure/workouts/KeyValueWorkoutRepository.js');
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r.value;},bad=(r,error,where)=>{assert.equal(r.ok,false,JSON.stringify(r));if(error)assert.equal(r.error,error);if(where)assert.equal(r.path,where);};
const T0='2026-10-29T10:00:00.000Z',at=ms=>new Date(Date.parse(T0)+ms).toISOString(),clone=v=>JSON.parse(JSON.stringify(v));let fixtures=0;
function template(exercise='russian-twist',sets=2,id='template'){
 let t=ok(w.createWorkoutTemplate({id,name:'Программа',createdAt:T0}));t=ok(w.addTemplateExercise(t,{id:'row',exerciseId:exercise},T0,catalog));
 for(let i=0;i<sets;i++)t=ok(w.addPlannedSet(t,'row',{id:'plan-'+i,...(catalog.getById(exercise).trackingType==='duration'?{targetDuration:30000}:{targetReps:8})},T0,catalog));return t;
}
function fixture(){
 const data=new Map(),scope='active-test-'+(++fixtures);let time=T0,ids=0,beforeWrite,afterWrite,beforeRead;
 const port=()=>({getItem:async k=>{if(beforeRead)await beforeRead(k);return data.get(k)??null;},setItem:async(k,v)=>{if(beforeWrite)await beforeWrite(k,v);data.set(k,v);if(afterWrite)await afterWrite(k,v);}});
 const storage=port();const service=(p=storage,lookup=catalog)=>w.createWorkoutService({...createKeyValueWorkoutRepository(p,'real'),identity:scope},lookup,{now:()=>time,nextId:()=>scope+'-'+(++ids)});
 const api=service(),controller=(api=service())=>w.createActiveWorkoutController(api,{now:()=>time,nextId:()=>scope+'-'+(++ids)});
 return {data,storage,port,api,service,controller,clock:v=>time=typeof v==='number'?at(v):v,hooks:h=>{beforeWrite=h?.beforeWrite;afterWrite=h?.afterWrite;beforeRead=h?.beforeRead;},key:'@chebufit/workouts/real'};
}
async function started(f,exercise='russian-twist',sets=2){const t=ok(await f.api.saveTemplate(template(exercise,sets)));return ok(await f.api.startActiveWorkout(t.id,'start-one'));}
const row=s=>s.exercises[0].id,slot=(s,n=0)=>s.execution.exercises[0].sets[n].id;
const complete=(s,n=0,measurements={reps:8},id='result-'+n)=>({type:'completeSet',exerciseInstanceId:row(s),slotId:slot(s,n),measurements,resultId:id});
const run=(f,s,c,ms=1000)=>f.api.executeActiveWorkout(s,c,at(ms));
const head=f=>JSON.parse(f.data.get(f.key+'/head'));

test('start from a saved template persists a single independent plan and empty actual results',async()=>{
 const f=fixture(),s=await started(f);assert.equal(s.templateId,'template');assert.equal(s.id,'start-one');assert.equal(s.execution.schemaVersion,1);assert.equal(s.execution.restDuration,90000);assert.equal(s.execution.timer,null);assert.equal(s.exercises[0].sets.length,0);assert.equal(s.execution.exercises[0].sets.length,2);assert.equal(s.execution.exercises[0].sets[0].status,'pending');
});
test('stable start request replays across services, including after terminal history',async()=>{
 const f=fixture(),s=await started(f),rev=head(f).revision;assert.deepEqual(ok(await f.service().startActiveWorkout('template','start-one')),s);assert.equal(head(f).revision,rev);
 const cancelled=ok(await run(f,s,{type:'cancel',confirmed:true}));assert.deepEqual(ok(await f.service().startActiveWorkout('template','start-one')),cancelled);assert.equal(ok(await f.api.listSessionHistory()).length,1);
});
test('concurrent start requests never create a second active workout',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const results=await Promise.all(Array.from({length:10},(_,i)=>f.service().startActiveWorkout('template','start-'+i)));assert.equal(results.filter(r=>r.ok).length,1);assert.equal(ok(await f.api.listActiveSessions()).length,1);results.filter(r=>!r.ok).forEach(r=>bad(r,'conflict','activeSession'));
});
test('legacy start/save APIs cannot bypass the one-active-session rule',async()=>{
 const f=fixture(),s=await started(f);bad(await f.api.startSession(),'conflict','activeSession');const legacy=ok(w.startWorkoutSession({id:'other',startedAt:T0},catalog));bad(await f.api.saveSession(legacy),'conflict','activeSession');assert.equal(ok(await f.api.loadSession(s.id)).id,s.id);
});
test('missing, empty and invalid template/start identities never write sessions',async()=>{
 const f=fixture();bad(await f.api.startActiveWorkout('missing','one'),'notFound');bad(await f.api.startActiveWorkout('template','bad/id'),'invalidId');ok(await f.api.saveTemplate(ok(w.createWorkoutTemplate({id:'empty',name:'Empty',createdAt:T0}))));bad(await f.api.startActiveWorkout('empty','one'),'invalidTemplate','emptyWorkout');assert.deepEqual(ok(await f.api.listActiveSessions()),[]);
});
test('a fresh storage port/service/controller restores the committed active snapshot and timer',async()=>{
 const f=fixture(),s=await started(f),recorded=ok(await run(f,s,complete(s)));f.clock(31000);const next=f.controller(f.service(f.port()));assert.deepEqual(ok(await next.restore()),recorded);assert.equal(ok(next.timer()).remaining,60000);assert.equal(ok(next.timer()).status,'running');
});
test('result recording preserves exact metric values, omitted weight and completion timestamp',async()=>{
 const f=fixture(),s=await started(f),first=ok(await run(f,s,complete(s,0,{reps:12})));assert.deepEqual(first.exercises[0].sets[0],{id:'result-0',order:0,reps:12,completedAt:at(1000)});const next=ok(await run(f,first,complete(first,1,{reps:0,weight:ok(w.weightFromKilograms('12.125'))}),2000));assert.equal(next.exercises[0].sets[1].weight,12125);assert.equal(next.execution.timer.id,'result-1');assert.equal(next.exercises[0].plannedSets[0].targetReps,8);
});
test('all catalog tracking modes accept their intended values without catalog mutations',async()=>{
 for(const [id,measurements] of [['push-up',{reps:15}],['plank',{duration:30250}],['farmers-walk',{duration:30000,distance:20500,weight:10000}],['farmers-walk',{distance:1000}]]){const f=fixture(),s=await started(f,id,1);const recorded=ok(await run(f,s,complete(s,0,measurements)));assert.deepEqual(Object.fromEntries(Object.keys(measurements).map(k=>[k,recorded.exercises[0].sets[0][k]])),measurements);}
});
test('invalid negative/fractional/NaN/null measurements and wrong tracking fields do not change storage',async()=>{
 const f=fixture(),s=await started(f),before=new Map(f.data);for(const values of [{reps:-1},{reps:1.5},{reps:NaN},{reps:1,weight:-1},{reps:1,weight:1.5},{reps:1,weight:null},{duration:1000},{reps:1,distance:1000},{reps:1,completedAt:T0}])bad(await run(f,s,complete(s,0,values)));assert.deepEqual(f.data,before);
});
test('identical completion replay never adds a result or restarts its timer',async()=>{
 const f=fixture(),s=await started(f),command=complete(s),first=ok(await run(f,s,command)),revision=head(f).revision;assert.deepEqual(ok(await run(f,s,command,2000)),first);assert.equal(head(f).revision,revision);assert.equal(first.execution.timer.startedAt,at(1000));bad(await run(f,s,complete(s,0,{reps:9}),3000),'conflict');
});
test('editing a recorded set keeps its original completion time and leaves rest unchanged',async()=>{
 const f=fixture(),s=await started(f),first=ok(await run(f,s,complete(s,0,{reps:8,weight:12000}))),edit={type:'editResult',exerciseInstanceId:row(first),slotId:slot(first),measurements:{reps:10}};const next=ok(await run(f,first,edit,2000));assert.equal(next.exercises[0].sets[0].reps,10);assert.equal('weight'in next.exercises[0].sets[0],false);assert.equal(next.exercises[0].sets[0].completedAt,at(1000));assert.deepEqual(next.execution.timer,first.execution.timer);assert.deepEqual(ok(await run(f,first,edit,3000)),next);
});
test('skipping records status/time independently of real results, with stable replay',async()=>{
 const f=fixture(),s=await started(f),command={type:'skipSet',exerciseInstanceId:row(s),slotId:slot(s)},skipped=ok(await run(f,s,command));assert.equal(skipped.execution.exercises[0].sets[0].skippedAt,at(1000));assert.deepEqual(skipped.exercises[0].sets,[]);assert.equal(skipped.execution.timer,null);assert.deepEqual(ok(await run(f,s,command,2000)),skipped);assert.equal(w.nextWorkoutSet(skipped).slotId,'plan-1');
});
test('completed results cannot be silently removed by skipping or generic snapshot updates',async()=>{
 const f=fixture(),s=await started(f),recorded=ok(await run(f,s,complete(s)));bad(await run(f,recorded,{type:'skipSet',exerciseInstanceId:row(s),slotId:slot(s)},2000),'invalidTransition');const stripped=clone(recorded);delete stripped.execution;stripped.exercises[0].sets=[];bad(await f.api.updateSession(recorded,stripped),'invalidTransition','managedExecution');assert.deepEqual(ok(await f.api.loadSession(s.id)),recorded);
});
test('extra sets are allocated once and use their reserved ID for actual results',async()=>{
 const f=fixture(),s=await started(f),add={type:'addExtraSet',exerciseInstanceId:row(s),id:'extra'},extra=ok(await run(f,s,add));assert.equal(extra.execution.exercises[0].sets.length,3);assert.deepEqual(ok(await run(f,s,add,2000)),extra);const done=ok(await run(f,extra,{type:'completeSet',exerciseInstanceId:row(extra),slotId:'extra',measurements:{reps:6}},3000));assert.equal(done.exercises[0].sets[0].id,'extra');assert.equal(done.execution.exercises[0].sets[2].resultSetId,'extra');
});
test('extra IDs may not reuse an exercise, planned set, recorded result or another slot',async()=>{
 const f=fixture(),s=await started(f);for(const id of [s.id,row(s),slot(s)])bad(await run(f,s,{type:'addExtraSet',exerciseInstanceId:row(s),id}),'duplicateId');
 const r=ok(await run(f,s,complete(s)));bad(await run(f,r,{type:'addExtraSet',exerciseInstanceId:row(s),id:'result-0'},2000),'duplicateId');
});
test('execution order is deterministic and reorder preserves targets/results/slot identity',async()=>{
 const f=fixture();let t=template();t=ok(w.addTemplateExercise(t,{id:'row-2',exerciseId:'plank'},T0,catalog));t=ok(w.addPlannedSet(t,'row-2',{id:'plan-time',targetDuration:30000},T0,catalog));ok(await f.api.saveTemplate(t));const s=ok(await f.api.startActiveWorkout(t.id,'start-one')),ids=s.exercises.map(e=>e.id).reverse();const reordered=ok(await run(f,s,{type:'reorderExercises',ids}));assert.deepEqual(reordered.exercises.map(e=>e.id),ids);assert.equal(w.nextWorkoutSet(reordered).slotId,'plan-time');assert.equal(reordered.exercises[1].plannedSets[0].targetReps,8);bad(await run(f,reordered,{type:'reorderExercises',ids:[ids[0],ids[0]]},2000),'invalidOrder');
});
test('completion requires resolved planned slots and at least one actual result',async()=>{
 const f=fixture(),s=await started(f);bad(await run(f,s,{type:'complete'}),'invalidTransition','pendingSets');const first=ok(await run(f,s,complete(s))),skipped=ok(await run(f,first,{type:'skipSet',exerciseInstanceId:row(s),slotId:slot(s,1)},2000));const done=ok(await run(f,skipped,{type:'complete'},3000));assert.equal(done.status,'completed');assert.equal(done.completedAt,at(3000));assert.equal(done.execution.timer.status,'skipped');assert.deepEqual(ok(await f.api.resumeActiveWorkout()),null);assert.equal(ok(await f.api.listSessionHistory()).length,1);assert.deepEqual(ok(await run(f,skipped,{type:'complete'},4000)),done);bad(await run(f,done,complete(s),5000),'invalidTransition');
});
test('all-skipped sessions cannot fabricate a completed workout',async()=>{
 const f=fixture(),s=await started(f,'russian-twist',1),skip=ok(await run(f,s,{type:'skipSet',exerciseInstanceId:row(s),slotId:slot(s)}));bad(await run(f,skip,{type:'complete'},2000),'invalidSession','emptyCompletion');
});
test('cancellation requires explicit confirmation and keeps recorded results/history',async()=>{
 const f=fixture(),s=await started(f),recorded=ok(await run(f,s,complete(s)));bad(await run(f,recorded,{type:'cancel',confirmed:false},2000),'invalidTransition','confirmationRequired');bad(await f.api.cancelSession(s.id),'invalidTransition','confirmationRequired');const cancelled=ok(await run(f,recorded,{type:'cancel',confirmed:true},2000));assert.equal(cancelled.status,'cancelled');assert.deepEqual(cancelled.exercises[0].sets,recorded.exercises[0].sets);assert.equal(cancelled.completedAt,undefined);assert.equal(cancelled.execution.timer.status,'skipped');assert.equal(w.nextWorkoutSet(cancelled),null);
});
test('template rename/edit/delete and catalog disappearance never rewrite active/history results',async()=>{
 const f=fixture(),s=await started(f),recorded=ok(await run(f,s,complete(s)));const t=ok(await f.api.loadTemplate('template'));ok(await f.api.updateTemplate(t,ok(w.renameWorkoutTemplate(t,'Новое имя',at(2000)))));ok(await f.api.deleteTemplate(t.id));const missing=f.service(f.port(),{getById:()=>null});assert.deepEqual(ok(await missing.resumeActiveWorkout()),recorded);const done=ok(await missing.executeActiveWorkout(recorded,{type:'cancel',confirmed:true},at(3000)));assert.deepEqual(done.exercises,recorded.exercises);
});
test('rest countdown uses timestamps, including exact elapsed background time and expiry',()=>{
 const timer=ok(w.startRestTimer('set',90000,T0));assert.equal(ok(w.restTimerRemaining(timer,at(30250))),59750);assert.equal(ok(w.restTimerRemaining(timer,at(120000))),0);assert.equal(ok(w.restTimerView(timer,at(120000))).status,'finished');assert.equal(timer.status,'running');
});
test('pause/resume persists remaining milliseconds and does not consume paused background time',()=>{
 const started=ok(w.startRestTimer('set',90000,T0)),paused=ok(w.pauseRestTimer(started,at(30250)));assert.equal(paused.remaining,59750);assert.equal(ok(w.restTimerRemaining(paused,at(300000))),59750);const resumed=ok(w.resumeRestTimer(paused,at(300000)));assert.equal(resumed.endsAt,at(359750));assert.equal(ok(w.restTimerRemaining(resumed,at(330000))),29750);assert.deepEqual(ok(w.pauseRestTimer(paused,at(60000))),paused);assert.deepEqual(ok(w.resumeRestTimer(resumed,at(330000))),resumed);
});
test('skip and expired pause/resume never create a second or negative timer',()=>{
 const timer=ok(w.startRestTimer('set',1000,T0)),skipped=ok(w.skipRestTimer(timer,at(500)));assert.equal(ok(w.restTimerRemaining(skipped,at(900))),0);assert.equal(ok(w.pauseRestTimer(timer,at(2000))).status,'finished');assert.equal(ok(w.resumeRestTimer(skipped,at(2000))).status,'skipped');
});
test('rest config is bounded integer milliseconds; zero disables future automatic timers',async()=>{
 for(const duration of [-1,1.5,NaN,Infinity,86400001])bad(w.startRestTimer('set',duration,T0));assert.equal(ok(w.startRestTimer('set',0,T0)).status,'finished');const f=fixture(),s=await started(f),config=ok(await run(f,s,{type:'configureRest',duration:0})),r=ok(await run(f,config,complete(config),2000));assert.equal(r.execution.timer,null);
});
test('rest configuration changes do not alter an already running timer',async()=>{
 const f=fixture(),s=await started(f),r=ok(await run(f,s,complete(s))),config=ok(await run(f,r,{type:'configureRest',duration:30000},2000));assert.deepEqual(config.execution.timer,r.execution.timer);const next=ok(await run(f,config,complete(config,1),3000));assert.equal(next.execution.timer.duration,30000);assert.equal(next.execution.timer.id,'result-1');bad(await run(f,next,{type:'pauseRest',timerId:'result-0'},4000),'conflict','timerId');
});
test('paused timers survive JSON/restart and resume with a new deadline only once',async()=>{
 const f=fixture(),s=await started(f),r=ok(await run(f,s,complete(s))),paused=ok(await run(f,r,{type:'pauseRest',timerId:'result-0'},31000));f.clock(300000);const api=f.service(f.port()),restored=ok(await api.resumeActiveWorkout());assert.deepEqual(restored,paused);assert.equal(ok(w.restTimerRemaining(restored.execution.timer,at(300000))),60000);const resumed=ok(await api.executeActiveWorkout(restored,{type:'resumeRest',timerId:'result-0'},at(300000)));const rev=head(f).revision;assert.deepEqual(ok(await api.executeActiveWorkout(restored,{type:'resumeRest',timerId:'result-0'},at(301000))),resumed);assert.equal(head(f).revision,rev);
});
test('backwards wall-clock movement returns an explicit error instead of extending rest silently',async()=>{
 const f=fixture(),s=await started(f),r=ok(await run(f,s,complete(s),10000));bad(w.restTimerRemaining(r.execution.timer,at(5000)),'invalidTimestamp');bad(await run(f,r,{type:'pauseRest',timerId:'result-0'},5000),'invalidTimestamp');
});
test('stale recorded-result edits conflict and leave the newer durable value unchanged',async()=>{
 const f=fixture(),s=await started(f),r=ok(await run(f,s,complete(s))),edit=reps=>({type:'editResult',exerciseInstanceId:row(r),slotId:slot(r),measurements:{reps}}),next=ok(await run(f,r,edit(10),2000));bad(await run(f,r,edit(11),3000),'conflict','sessionSnapshot');assert.deepEqual(ok(await f.api.loadSession(s.id)),next);
});
test('corrupt and unsupported execution schemas preserve raw storage and report errors',async()=>{
 const f=fixture(),s=await started(f),pointer=head(f),key=f.key+'/'+pointer.slot,raw=JSON.parse(f.data.get(key));raw.sessions[0].execution.schemaVersion=99;f.data.set(key,JSON.stringify(raw));const before=new Map(f.data);bad(await f.api.resumeActiveWorkout(),'unsupportedSchema');assert.deepEqual(f.data,before);raw.sessions[0].execution.schemaVersion=1;raw.sessions[0].execution.exercises[0].sets[0].order=4;f.data.set(key,JSON.stringify(raw));bad(await f.api.resumeActiveWorkout(),'corruptData');
});
test('execution schema rejects lost result bindings, duplicate slots, forged timers and pending completed history',async()=>{
 const f=fixture(),s=await started(f),r=ok(await run(f,s,complete(s)));for(const mutate of [x=>x.execution.exercises[0].sets[0].resultSetId='missing',x=>x.execution.exercises[0].sets[1].id=x.execution.exercises[0].sets[0].id,x=>x.execution.timer.id='missing',x=>{x.status='completed';x.completedAt=at(2000);}]){const corrupt=clone(r);mutate(corrupt);bad(w.parseWorkoutSession(corrupt));}
});
test('legacy active sessions adopt plans without guessing correspondence for old recorded results',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const legacy=ok(await f.api.startSession('template')),recorded=ok(w.recordCompletedSet(legacy,row(legacy),{id:'legacy-result',reps:9,completedAt:at(1000)}));ok(await f.api.updateSession(legacy,recorded));const adopted=ok(await f.api.resumeActiveWorkout());assert.deepEqual(adopted.exercises[0].sets,recorded.exercises[0].sets);assert.deepEqual(adopted.execution.exercises[0].sets.map(s=>s.status),['pending','pending','completed']);assert.equal(adopted.execution.exercises[0].sets[2].source,'extra');assert.equal(adopted.execution.timer,null);assert.deepEqual(ok(await f.api.resumeActiveWorkout()),adopted);
});
test('multiple legacy active sessions block resume without choosing or deleting user data',async()=>{
 const f=fixture(),one=ok(w.startWorkoutSession({id:'old-one',startedAt:T0},catalog)),two=ok(w.startWorkoutSession({id:'old-two',startedAt:T0},catalog));const repository={...createKeyValueWorkoutRepository(f.storage,'real')};ok(await repository.save({...w.initialWorkoutState('real'),revision:1,sessions:[one,two]},0));const before=new Map(f.data);bad(await f.api.resumeActiveWorkout(),'conflict','multipleActiveSessions');assert.deepEqual(f.data,before);ok(await f.api.cancelSession(one.id));assert.equal(ok(await f.api.resumeActiveWorkout()).id,two.id);
});
test('controller cancellation request/dismiss/confirm is explicit and leaves records intact',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());const before=new Map(f.data),request=ok(c.requestCancellation());assert.deepEqual(ok(c.requestCancellation()),request);assert.deepEqual(f.data,before);c.dismissCancellation();bad(await c.confirmCancellation(request.id),'conflict');const next=ok(c.requestCancellation());assert.equal(ok(await c.confirmCancellation(next.id)).status,'cancelled');assert.deepEqual(ok(await f.api.loadSession(s.id)).exercises,s.exercises);
});
test('controller duplicate start/button actions lock synchronously across pending storage work',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const c=f.controller(),request=c.createStartRequest('template');let release;const gate=new Promise(r=>release=r);f.hooks({beforeWrite:()=>gate});const first=c.start(request);bad(await c.start(request),'conflict');assert.equal(c.getSnapshot().busy,true);release();ok(await first);f.hooks();const recorded=c.dispatch(complete(c.getSnapshot().session));bad(await c.dispatch(complete(c.getSnapshot().session)),'conflict');ok(await recorded);assert.equal(c.getSnapshot().session.exercises[0].sets.length,1);
});
test('ordinary write failure preserves the acknowledged session and exact pending command for retry',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());f.clock(1000);f.hooks({beforeWrite:()=>{throw Error('disk full');}});bad(await c.dispatch(complete(s)),'storageUnavailable');assert.deepEqual(c.getSnapshot().session,s);assert.equal(c.getSnapshot().pendingAction.command.measurements.reps,8);bad(await c.restore(),'conflict','pendingAction');f.hooks();f.clock(31000);const recorded=ok(await c.retryPending());assert.equal(recorded.exercises[0].sets[0].completedAt,at(1000));assert.equal(ok(c.timer()).remaining,60000);assert.equal(c.getSnapshot().pendingAction,null);
});
test('ambiguous committed writes block the old controller; fresh restore recovers exactly one result/timer',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());f.clock(1000);f.hooks({afterWrite:k=>{if(k.endsWith('/head'))throw Error('lost acknowledgement');}});bad(await c.dispatch(complete(s)),'writeUncertain');assert.equal(c.getSnapshot().blocked,true);assert.ok(c.getSnapshot().pendingAction);bad(await c.retryPending(),'writeUncertain');bad(c.discardPending(true),'writeUncertain');bad(await f.service().resumeActiveWorkout(),'writeUncertain');f.hooks();const fresh=f.controller(f.service(f.port())),restored=ok(await fresh.restore());assert.equal(restored.exercises[0].sets.length,1);assert.equal(restored.execution.timer.id,'result-0');assert.deepEqual(ok(await f.service(f.port()).executeActiveWorkout(s,complete(s),at(2000))),restored);
});
test('pending input is detached, conflicts require explicit discard, and restore never hides pending data',async()=>{
 const f=fixture(),s=await started(f),a=f.controller(),b=f.controller();ok(await a.restore());ok(await b.restore());f.clock(1000);const first=ok(await a.dispatch(complete(s))),other={type:'skipSet',exerciseInstanceId:row(s),slotId:slot(s,1)};bad(await b.dispatch(other),'conflict');other.slotId='changed-after-call';assert.equal(b.getSnapshot().pendingAction.command.slotId,'plan-1');bad(b.discardPending(false),'invalidTransition','confirmationRequired');ok(b.discardPending(true));assert.deepEqual(ok(await b.restore()),first);
});
test('timer projections perform no writes or subscriptions and can be read after backgrounding',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());f.clock(1000);ok(await c.dispatch(complete(s)));const before=new Map(f.data);for(let i=1;i<=200;i++){f.clock(1000+i*1000);ok(c.timer());}assert.deepEqual(f.data,before);assert.equal(ok(c.timer()).remaining,0);
});
test('invalid commands, identities, confirmation flags and timestamp input remain explicit failures',async()=>{
 const f=fixture(),s=await started(f),before=new Map(f.data);for(const command of [null,{}, {type:'bad'}, {type:'complete',unexpected:1},{type:'cancel'},{type:'configureRest',duration:-1},{type:'addExtraSet',exerciseInstanceId:row(s),id:'bad/id'},{...complete(s),measurements:{reps:8,unexpected:1}}])bad(await f.api.executeActiveWorkout(s,command,at(1000)));bad(await f.api.executeActiveWorkout(s,complete(s),'bad-time'),'invalidTimestamp');assert.deepEqual(f.data,before);
});

test('legacy maximum planned and actual sets adopt without truncation or invented linkage',()=>{
 const source=template('russian-twist',200),legacy=ok(w.startWorkoutSession({id:'legacy',startedAt:T0,template:source,exerciseIds:['session-row']},catalog));
 const value=clone(legacy);value.exercises[0].sets=Array.from({length:200},(_,order)=>({id:'old-result-'+order,order,reps:1,completedAt:T0}));
 const adopted=ok(w.initializeWorkoutExecution(value));assert.equal(adopted.execution.exercises[0].sets.length,400);assert.equal(adopted.exercises[0].sets.length,200);assert.equal(adopted.execution.exercises[0].sets.filter(s=>s.status==='pending').length,200);
 bad(w.applyActiveWorkoutCommand(adopted,{type:'addExtraSet',exerciseInstanceId:'session-row',id:'one-too-many'},T0),'limitExceeded');
});
test('a planned result cannot steal a pending extra-set ID',async()=>{
 const f=fixture(),s=await started(f),extra=ok(await run(f,s,{type:'addExtraSet',exerciseInstanceId:row(s),id:'reserved-extra'}));const before=new Map(f.data);bad(await run(f,extra,complete(extra,0,{reps:8},'reserved-extra'),2000),'invalidSession');assert.deepEqual(f.data,before);
});
test('stale cancellation confirmation conflicts instead of discarding newly recorded results',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());const request=ok(c.requestCancellation()),recorded=ok(await run(f,s,complete(s)));f.clock(2000);bad(await c.confirmCancellation(request.id),'conflict');assert.equal(ok(await f.api.loadSession(s.id)).status,'inProgress');assert.deepEqual(ok(await f.api.loadSession(s.id)).exercises,recorded.exercises);ok(c.discardPending(true));ok(await c.restore());const fresh=ok(c.requestCancellation());assert.equal(ok(await c.confirmCancellation(fresh.id)).exercises[0].sets.length,1);
});
test('failure before the commit pointer preserves old results/timer and retries safely',async()=>{
 const f=fixture(),s=await started(f),first=ok(await run(f,s,complete(s))),c=f.controller();ok(await c.restore());f.clock(2000);f.hooks({beforeWrite:k=>{if(k.endsWith('/head'))throw Error('pointer write failed');}});bad(await c.dispatch(complete(first,1)),'storageUnavailable');assert.deepEqual(c.getSnapshot().session,first);f.hooks();assert.deepEqual(ok(await f.service(f.port()).resumeActiveWorkout()),first);const next=ok(await c.retryPending());assert.equal(next.exercises[0].sets.length,2);assert.equal(next.execution.timer.id,'result-1');assert.equal(next.exercises[0].sets[1].completedAt,at(2000));
});
test('ambiguous start restores the committed session rather than generating another session',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const c=f.controller(),request=c.createStartRequest('template');f.hooks({afterWrite:k=>{if(k.endsWith('/head'))throw Error('acknowledgement');}});bad(await c.start(request),'writeUncertain');assert.equal(c.getSnapshot().session,null);assert.equal(c.getSnapshot().pendingAction.requestId,request.requestId);f.hooks();const fresh=f.controller(f.service(f.port()));assert.equal(ok(await fresh.restore()).id,request.requestId);assert.equal(ok(await f.service(f.port()).listActiveSessions()).length,1);
});
test('invalid measurements can be corrected without discarding any confirmed data',async()=>{
 const f=fixture(),s=await started(f),c=f.controller();ok(await c.restore());f.clock(1000);bad(await c.dispatch(complete(s,0,{duration:1000})),'invalidSet');assert.equal(c.getSnapshot().pendingAction,null);assert.equal(ok(await c.dispatch(complete(s))).exercises[0].sets.length,1);bad(await c.start(null),'invalidId');
});
test('existing legacy session IDs can be explicitly adopted through an idempotent start replay',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const legacy=ok(await f.api.startSession('template'));const adopted=ok(await f.api.startActiveWorkout('template',legacy.id));assert.equal(adopted.id,legacy.id);assert.ok(adopted.execution);assert.equal(ok(await f.api.listActiveSessions()).length,1);
});
test('rows without planned sets support explicit extra sets, and observers cannot invalidate commits',async()=>{
 const f=fixture(),s=await started(f,'push-up',0),c=f.controller();ok(await c.restore());let events=0;const off=c.subscribe(()=>{events++;throw Error('observer');});f.clock(1000);ok(await c.dispatch({type:'addExtraSet',exerciseInstanceId:row(s),id:'extra'}));f.clock(2000);ok(await c.dispatch({type:'completeSet',exerciseInstanceId:row(s),slotId:'extra',measurements:{reps:5}}));f.clock(3000);assert.equal(ok(await c.dispatch({type:'complete'})).status,'completed');assert.ok(events>=6);off();
});
