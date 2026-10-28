'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.join(process.env.CHEBUFIT_BUILD,p));
const w=load('features/workouts/index.js');
const {exerciseCatalog:catalog}=load('application/workouts/exerciseCatalog.js');
const {createKeyValueWorkoutRepository}=load('infrastructure/workouts/KeyValueWorkoutRepository.js');
const ok=result=>{assert.equal(result.ok,true,JSON.stringify(result));return result.value;};
const bad=(result,error)=>{assert.equal(result.ok,false,JSON.stringify(result));if(error)assert.equal(result.error,error);};
const T0='2026-10-27T10:00:00.000Z',T1='2026-10-27T10:01:00.000Z',T2='2026-10-27T10:02:00.000Z';
const clone=value=>JSON.parse(JSON.stringify(value));
const template=(id='template-one')=>ok(w.createWorkoutTemplate({id,name:'Strength',description:'A personal plan',createdAt:T0}));
function plan(id='template-one',exerciseId='russian-twist'){
 let value=ok(w.addTemplateExercise(template(id),{id:'planned-exercise',exerciseId,notes:'Controlled movement'},T0,catalog));
 const tracking=catalog.getById(exerciseId).trackingType;
 return ok(w.addPlannedSet(value,'planned-exercise',{id:'planned-set',...(tracking==='duration'?{targetDuration:ok(w.durationFromSeconds('30'))}:{targetReps:8,targetWeight:ok(w.weightFromKilograms('12.5'))})},T0,catalog));
}
const session=(id='session-one',exerciseId='russian-twist')=>ok(w.startWorkoutSession({id,startedAt:T0,template:plan('template-one',exerciseId),exerciseIds:['session-exercise']},catalog));
let fixtures=0;
function fixture(mode='real'){
 const data=new Map(),events=[],scope='workout-test-'+(++fixtures);let clock=T0,sequence=0,beforeWrite,afterWrite,beforeRead;
 const storage={getItem:async key=>{if(beforeRead)await beforeRead(key);return data.get(key)??null;},setItem:async(key,value)=>{events.push({key,value});if(beforeWrite)await beforeWrite(key,value);data.set(key,value);if(afterWrite)await afterWrite(key,value);}};
 const repository=(selected=mode)=>({...createKeyValueWorkoutRepository(storage,selected),identity:scope+'-'+selected});
 const service=(selected=mode,lookup=catalog)=>w.createWorkoutService(repository(selected),lookup,{now:()=>clock,nextId:()=>scope+'-'+(++sequence)});
 const api=service();
 return {data,events,storage,repository,service,api,key:'@chebufit/workouts/'+mode,clock:value=>{clock=value;},hooks(input={}){beforeWrite=input.beforeWrite;afterWrite=input.afterWrite;beforeRead=input.beforeRead;}};
}
const stateIn=f=>{const head=JSON.parse(f.data.get(f.key+'/head'));return JSON.parse(f.data.get(f.key+'/'+head.slot));};
const positionIn=f=>JSON.parse(f.data.get(f.key+'/head'));

test('metric decimals convert exactly to integer units and round-trip without floating point multiplication',()=>{
 for(const [input,units] of [['0',0],['0.001',1],['0.1',100],['12.125',12125],['62.5',62500],['9007199254740.991',Number.MAX_SAFE_INTEGER]]){
  assert.equal(ok(w.weightFromKilograms(input)),units);assert.equal(ok(w.weightToKilograms(units)),input);
 }
 assert.equal(ok(w.durationFromSeconds('90.25')),90250);assert.equal(ok(w.durationToSeconds(90250)),'90.25');
 assert.equal(ok(w.distanceFromMeters('1000.125')),1000125);assert.equal(ok(w.distanceToMeters(1000125)),'1000.125');
});
test('metric parsing rejects negatives, floats as inputs, precision loss, exponents, NaN and overflow',()=>{
 for(const value of ['-1','-0','1.0001','1e3','Infinity','NaN','01',' 1','1,5','9007199254740.992',NaN,Infinity,0.1,null,undefined])bad(w.weightFromKilograms(value),'invalidValue');
 for(const value of [-1,-0,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,null])bad(w.weightToKilograms(value),'invalidValue');
});
test('templates are validated, detached, deeply frozen drafts with stable timestamps',()=>{
 const input={id:'one',name:'Plan',description:'Optional',createdAt:T0};const value=ok(w.createWorkoutTemplate(input));input.name='Changed';
 assert.equal(value.name,'Plan');assert.equal(value.updatedAt,T0);assert.deepEqual(value.exercises,[]);assert.ok(Object.isFrozen(value.exercises));
 assert.throws(()=>{value.name='mutate';},TypeError);assert.equal(ok(w.renameWorkoutTemplate(value,'Renamed',T1)).name,'Renamed');assert.equal(value.name,'Plan');
});
test('template names, IDs, descriptions and real ISO instants reject malformed or unknown data',()=>{
 for(const patch of [{name:''},{name:' bad '},{name:'bad\nname'},{name:'x'.repeat(121)},{id:'bad/id'},{id:''},{description:null},{description:''},{unexpected:1},{createdAt:'2026-02-30T00:00:00.000Z'},{createdAt:'2026-10-27T10:00:00Z'}])bad(w.createWorkoutTemplate({id:'one',name:'Plan',createdAt:T0,...patch}));
 bad(w.renameWorkoutTemplate(template(),'New','2025-01-01T00:00:00.000Z'),'invalidTimestamp');
 bad(w.parseWorkoutTemplate({...clone(template()),updatedAt:'2025-01-01T00:00:00.000Z'}),'invalidTimestamp');
});
test('canonical exercises only: aliases, missing IDs and translated names never become persisted identities',()=>{
 for(const [exerciseId,error] of [['EX-017','invalidTemplate'],['Жим штанги сидя','invalidTemplate'],['not-a-movement','unknownExercise'],['seated-dumbbell-shoulder-press','unknownExercise']])bad(w.addTemplateExercise(template(),{id:'row',exerciseId},T0,catalog),error);
 const value=ok(w.addTemplateExercise(template(),{id:'row',exerciseId:'barbell-overhead-press'},T0,catalog));assert.equal(value.exercises[0].exerciseId,'barbell-overhead-press');
 assert.equal(value.exercises[0].name,undefined);assert.equal(value.exercises[0].media,undefined);
});
test('exercise reordering is an exact permutation; removal compacts order without changing IDs',()=>{
 let value=template();for(const [id,exerciseId] of [['a','push-up'],['b','plank'],['c','push-up']])value=ok(w.addTemplateExercise(value,{id,exerciseId},T0,catalog));
 const sorted=ok(w.reorderTemplateExercises(value,['c','a','b'],T1));assert.deepEqual(sorted.exercises.map(e=>[e.id,e.order]),[['c',0],['a',1],['b',2]]);
 const removed=ok(w.removeTemplateExercise(sorted,'a',T2));assert.deepEqual(removed.exercises.map(e=>[e.id,e.order]),[['c',0],['b',1]]);assert.equal(value.exercises[0].id,'a');
 for(const order of [['a','a','b'],['a','b'],['a','b','unknown'],undefined])bad(w.reorderTemplateExercises(value,order,T1),'invalidOrder');
 bad(w.removeTemplateExercise(value,'missing',T1),'notFound');
});
test('planned sets add/update/remove in stable order; unknown weight stays absent rather than zero',()=>{
 let value=plan();assert.equal(value.exercises[0].plannedSets[0].targetWeight,12500);
 value=ok(w.addPlannedSet(value,'planned-exercise',{id:'second',targetReps:5},T1,catalog));
 value=ok(w.updatePlannedSet(value,'planned-exercise','planned-set',{targetReps:10,targetWeight:undefined},T1,catalog));
 assert.equal(value.exercises[0].plannedSets[0].targetReps,10);assert.equal('targetWeight'in value.exercises[0].plannedSets[0],false);
 value=ok(w.removePlannedSet(value,'planned-exercise','planned-set',T2));assert.deepEqual(value.exercises[0].plannedSets.map(s=>[s.id,s.order]),[['second',0]]);
 bad(w.updatePlannedSet(value,'planned-exercise','second',{id:'override'},T2,catalog),'invalidSet');bad(w.removePlannedSet(value,'missing','second',T2),'notFound');
});
test('planned values reject negative, fractional units, null and incompatible tracking fields',()=>{
 const value=plan();for(const patch of [{targetReps:-1},{targetReps:1.5},{targetWeight:-1},{targetWeight:12.5},{targetWeight:null},{targetDuration:1000},{targetDistance:1000},{targetReps:NaN}])bad(w.updatePlannedSet(value,'planned-exercise','planned-set',patch,T1,catalog),'invalidSet');
 const timed=plan('timed','plank');bad(w.updatePlannedSet(timed,'planned-exercise','planned-set',{targetReps:3},T1,catalog),'invalidSet');
});
test('duplicate entity IDs, sparse/out-of-order arrays and resource bounds are rejected without repair',()=>{
 const value=clone(plan());value.exercises[0].plannedSets[0].id=value.exercises[0].id;bad(w.parseWorkoutTemplate(value),'duplicateId');
 const order=clone(plan());order.exercises[0].plannedSets[0].order=2;bad(w.parseWorkoutTemplate(order),'invalidOrder');
 const repeated=clone(plan());repeated.exercises.push({...repeated.exercises[0],order:1});bad(w.parseWorkoutTemplate(repeated),'duplicateId');
 const excessive=clone(template());excessive.exercises=Array(w.workoutLimits.exercises+1).fill(null);bad(w.parseWorkoutTemplate(excessive),'limitExceeded');
});
test('session start snapshots plan/notes/tracking but never reports planned targets as actual performance',()=>{
 const source=plan(),value=ok(w.startWorkoutSession({id:'session',startedAt:T0,template:source,exerciseIds:['fresh-row']},catalog));
 assert.equal(value.templateId,source.id);assert.equal(value.exercises[0].id,'fresh-row');assert.equal(value.exercises[0].trackingType,'weightReps');assert.equal(value.exercises[0].notes,'Controlled movement');
 assert.deepEqual(value.exercises[0].sets,[]);assert.deepEqual(value.exercises[0].plannedSets,source.exercises[0].plannedSets);assert.notEqual(value.exercises[0].plannedSets,source.exercises[0].plannedSets);
 assert.ok(Object.isFrozen(value.exercises[0].plannedSets[0]));bad(w.startWorkoutSession({id:'session',startedAt:T0,template:source,exerciseIds:[]},catalog),'invalidId');
});
test('ad-hoc sessions add, remove and reorder exercises without inventing a template reference',()=>{
 let value=ok(w.startWorkoutSession({id:'adhoc',startedAt:T0},catalog));assert.equal(value.templateId,undefined);
 value=ok(w.addSessionExercise(value,{id:'a',exerciseId:'push-up'},catalog));value=ok(w.addSessionExercise(value,{id:'b',exerciseId:'plank'},catalog));
 value=ok(w.reorderSessionExercises(value,['b','a']));assert.deepEqual(value.exercises.map(e=>[e.id,e.order]),[['b',0],['a',1]]);
 value=ok(w.removeSessionExercise(value,'b'));assert.equal(value.exercises[0].order,0);bad(w.addSessionExercise(value,{id:'a',exerciseId:'push-up'},catalog),'duplicateId');
});
for(const exerciseId of ['russian-twist','barbell-bench-press','push-up'])test(exerciseId+' records repetitions with omitted or explicitly zero weight',()=>{
 const original=session('optional-'+exerciseId,exerciseId),a=ok(w.recordCompletedSet(original,'session-exercise',{id:'first',reps:8}));
 assert.equal('weight'in a.exercises[0].sets[0],false);assert.equal(original.exercises[0].sets.length,0);
 const b=ok(w.recordCompletedSet(a,'session-exercise',{id:'second',reps:0,weight:ok(w.weightFromKilograms('0'))}));assert.equal(b.exercises[0].sets[1].weight,0);assert.equal(b.exercises[0].sets[1].order,1);
});
test('duration and distance can be recorded independently or together, with optional carry load',()=>{
 let value=session('carry','farmers-walk');value=ok(w.recordCompletedSet(value,'session-exercise',{id:'distance-only',distance:ok(w.distanceFromMeters('40.5')),weight:ok(w.weightFromKilograms('24'))}));
 value=ok(w.recordCompletedSet(value,'session-exercise',{id:'time-only',duration:ok(w.durationFromSeconds('30.25'))}));
 value=ok(w.recordCompletedSet(value,'session-exercise',{id:'both',duration:0,distance:0}));assert.deepEqual(value.exercises[0].sets.map(s=>s.order),[0,1,2]);
 assert.equal(value.exercises[0].sets[0].distance,40500);assert.equal(value.exercises[0].sets[1].duration,30250);
});
test('completed metrics reject negative values, overflow, invalid timestamps and wrong tracking contracts',()=>{
 const reps=session(),timed=session('timed','plank');
 for(const input of [{reps:-1},{reps:1.5},{weight:100},{reps:8,weight:null},{reps:8,weight:-1},{reps:8,weight:1.1},{reps:Infinity},{reps:8,duration:1},{reps:8,completedAt:'not-a-date'},{reps:8,completedAt:'2020-01-01T00:00:00.000Z'}])bad(w.recordCompletedSet(reps,'session-exercise',{id:'set',...input}));
 for(const input of [{},{reps:8},{duration:-1},{distance:-1},{duration:NaN}])bad(w.recordCompletedSet(timed,'session-exercise',{id:'set',...input}));
});
test('editing an actual set preserves ID/order and can clear optional weight/timestamp',()=>{
 const original=ok(w.recordCompletedSet(session(),'session-exercise',{id:'actual',reps:8,weight:12500,completedAt:T1}));
 const value=ok(w.editCompletedSet(original,'session-exercise','actual',{reps:10,weight:undefined,completedAt:undefined}));
 assert.deepEqual(value.exercises[0].sets[0],{id:'actual',order:0,reps:10});assert.equal(original.exercises[0].sets[0].weight,12500);
 bad(w.editCompletedSet(value,'session-exercise','missing',{reps:1}),'notFound');bad(w.editCompletedSet(value,'session-exercise','actual',{order:5}),'invalidSet');
});
test('finish and cancel are explicit one-way transitions; completed history cannot be edited',()=>{
 const active=ok(w.recordCompletedSet(session(),'session-exercise',{id:'actual',reps:8,completedAt:T1})),done=ok(w.finishWorkoutSession(active,T2));
 assert.equal(done.status,'completed');assert.equal(done.completedAt,T2);bad(w.finishWorkoutSession(done,T2),'invalidTransition');bad(w.cancelWorkoutSession(done),'invalidTransition');bad(w.editCompletedSet(done,'session-exercise','actual',{reps:9}),'invalidTransition');
 const cancelled=ok(w.cancelWorkoutSession(active));assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.completedAt,undefined);assert.equal(cancelled.exercises[0].sets.length,1);bad(w.recordCompletedSet(cancelled,'session-exercise',{id:'other',reps:1}),'invalidTransition');
});
test('completion requires actual data and valid chronology, while cancellation allows an empty session',()=>{
 bad(w.finishWorkoutSession(session(),T2),'invalidSession');
 const active=ok(w.recordCompletedSet(session(),'session-exercise',{id:'actual',reps:8,completedAt:T2}));bad(w.finishWorkoutSession(active,T1),'invalidTimestamp');
 const empty=ok(w.startWorkoutSession({id:'empty',startedAt:T0},catalog));assert.equal(ok(w.cancelWorkoutSession(empty)).status,'cancelled');
 bad(w.parseWorkoutSession({...clone(active),status:'completed'}),'invalidTransition');bad(w.parseWorkoutSession({...clone(active),completedAt:T2}),'invalidTransition');
});
test('schema validation checks exact version, units, mode, nested data and root identities',()=>{
 const initial=w.initialWorkoutState('real');assert.ok(Object.isFrozen(initial));ok(w.decodeWorkoutState(initial,'real'));
 assert.ok(Object.isFrozen(w.workoutUnits));assert.ok(Object.isFrozen(w.workoutLimits));assert.throws(()=>{w.workoutUnits.weight='kg';},TypeError);
 for(const patch of [{schemaVersion:'1'},{mode:'developmentDemo'},{units:{weight:'kg',duration:'ms',distance:'mm'}},{unexpected:1},{templates:null},{revision:-1}])bad(w.decodeWorkoutState({...initial,...patch},'real'),'corruptData');
 bad(w.decodeWorkoutState({...initial,schemaVersion:2},'real'),'unsupportedSchema');bad(w.decodeWorkoutState({...initial,templates:[template()]},'real'),'corruptData');
 bad(w.decodeWorkoutState({...initial,revision:1,templates:[template(),template()]},'real'),'corruptData');
 bad(w.decodeWorkoutState({...initial,revision:1,templates:[template()],deletedTemplateIds:['template-one']},'real'),'corruptData');
});
test('templates persist across services; rename/update/delete are explicit, immutable and tombstoned',async()=>{
 const f=fixture(),one=ok(await f.api.saveTemplate(plan()));assert.equal(ok(await f.service().loadTemplate(one.id)).name,'Strength');
 const renamed=ok(w.renameWorkoutTemplate(one,'Updated',T1));ok(await f.api.updateTemplate(one,renamed));assert.equal(ok(await f.service().listTemplates())[0].name,'Updated');
 ok(await f.api.deleteTemplate(one.id));assert.equal(ok(await f.api.loadTemplate(one.id)),null);assert.deepEqual(ok(await f.api.listTemplates()),[]);
 bad(await f.api.saveTemplate(one),'duplicateId');assert.deepEqual(stateIn(f).deletedTemplateIds,[one.id]);bad(await f.api.deleteTemplate('missing'),'notFound');
 bad(await f.api.saveSession(ok(w.startWorkoutSession({id:one.id,startedAt:T0},catalog))),'duplicateId');
});
test('all loaded entities remain detached and frozen; invalid loads and missing IDs return explicit results',async()=>{
 const f=fixture();assert.equal(ok(await f.api.loadTemplate('missing')),null);assert.equal(ok(await f.api.loadSession('missing')),null);bad(await f.api.loadTemplate('bad/id'),'invalidId');
 const value=ok(await f.api.saveTemplate(plan()));assert.throws(()=>{value.exercises[0].plannedSets[0].targetReps=99;},TypeError);
 const loaded=ok(await f.api.loadTemplate(value.id));assert.notEqual(loaded,value);assert.equal(loaded.exercises[0].plannedSets[0].targetReps,8);
});
test('same-timestamp stale template editors cannot silently overwrite a previous successful edit',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));const a=ok(w.renameWorkoutTemplate(old,'A',T0)),b=ok(w.renameWorkoutTemplate(old,'B',T0));
 ok(await f.api.updateTemplate(old,a));bad(await f.service().updateTemplate(old,b),'conflict');assert.equal(ok(await f.api.loadTemplate(old.id)).name,'A');
});
test('concurrent creates across services are serialized without losing templates or IDs',async()=>{
 const f=fixture();const results=await Promise.all(Array.from({length:20},(_,i)=>f.service().saveTemplate(template('template-'+i))));results.forEach(ok);assert.equal(ok(await f.api.listTemplates()).length,20);assert.equal(stateIn(f).revision,20);
 bad(await f.api.saveTemplate(template('template-0')),'duplicateId');
});
test('service captures mutable inputs before awaiting and publishes only acknowledged commits',async()=>{
 const f=fixture();let notifications=0;const unsubscribe=f.api.subscribe(()=>{notifications++;});const isolate=f.api.subscribe(()=>{throw Error('listener');});
 const input=clone(plan()),pending=f.api.saveTemplate(input);input.name='Changed';input.exercises[0].notes='Changed';assert.equal(ok(await pending).name,'Strength');assert.equal(notifications,1);
 f.hooks({beforeWrite:()=>{throw Error('disk');}});bad(await f.api.saveTemplate(template('failed')),'storageUnavailable');assert.equal(notifications,1);
 f.hooks();ok(await f.api.saveTemplate(template('recovered')));assert.equal(notifications,2);unsubscribe();isolate();
});
test('session plan and actual history survive template edits and deletion, including a restarted service',async()=>{
 const f=fixture(),source=ok(await f.api.saveTemplate(plan())),started=ok(await f.api.startSession(source.id));const row=started.exercises[0].id;
 const withSet=ok(w.recordCompletedSet(started,row,{id:'actual',reps:9,completedAt:T1}));ok(await f.api.updateSession(started,withSet));
 const edited=ok(w.updatePlannedSet(source,'planned-exercise','planned-set',{targetReps:50},T1,catalog));ok(await f.api.updateTemplate(source,edited));ok(await f.api.deleteTemplate(source.id));
 f.clock(T2);const done=ok(await f.api.completeSession(started.id));assert.equal(done.exercises[0].plannedSets[0].targetReps,8);assert.equal(done.exercises[0].sets[0].reps,9);
 const history=ok(await f.service().listSessionHistory());assert.equal(history.length,1);assert.deepEqual(history[0],done);assert.equal(ok(await f.api.loadTemplate(source.id)),null);assert.deepEqual(ok(await f.api.listActiveSessions()),[]);
});
test('ad-hoc sessions persist, active sessions are resumable, and cancelled attempts remain in history',async()=>{
 const f=fixture(),started=ok(await f.api.startSession());assert.equal(started.templateId,undefined);assert.equal(ok(await f.api.listActiveSessions())[0].id,started.id);assert.deepEqual(ok(await f.api.listSessionHistory()),[]);
 const added=ok(w.addSessionExercise(started,{id:'ad-hoc-exercise',exerciseId:'push-up'},catalog));ok(await f.api.updateSession(started,added));const cancelled=ok(await f.api.cancelSession(started.id));
 assert.equal(cancelled.status,'cancelled');assert.equal(ok(await f.service().listSessionHistory())[0].id,started.id);bad(await f.api.completeSession(started.id),'invalidTransition');
});
test('stale session edits conflict and cannot change snapshot identity, tracking or planned targets',async()=>{
 const f=fixture(),source=ok(await f.api.saveTemplate(plan())),before=ok(await f.api.startSession(source.id)),row=before.exercises[0].id;
 const next=ok(w.recordCompletedSet(before,row,{id:'first',reps:1}));ok(await f.api.updateSession(before,next));
 bad(await f.service().updateSession(before,ok(w.recordCompletedSet(before,row,{id:'second',reps:2}))),'conflict');
 const mutated=clone(next);mutated.exercises[0].plannedSets[0].targetReps=100;bad(await f.api.updateSession(next,mutated),'conflict');
 bad(await f.api.updateSession(next,{...next,startedAt:T1}),'conflict');
});
test('historical exercise snapshots load and finish even if their catalog entry later disappears',async()=>{
 const f=fixture(),value=ok(await f.api.saveSession(session())),missing={getById:()=>null},api=f.service('real',missing);
 const next=ok(w.recordCompletedSet(value,'session-exercise',{id:'actual',reps:8}));ok(await api.updateSession(value,next));f.clock(T2);ok(await api.completeSession(value.id));
 assert.equal(ok(await api.listSessionHistory())[0].exercises[0].exerciseId,'russian-twist');bad(await api.saveTemplate(plan('unknown-new')),'unknownExercise');
});
test('template/history sorting is deterministic on timestamps with stable ID tie breaks',async()=>{
 const f=fixture();for(const id of ['b','a'])ok(await f.api.saveTemplate(template(id)));assert.deepEqual(ok(await f.api.listTemplates()).map(t=>t.id),['a','b']);
 for(const id of ['session-b','session-a'])ok(await f.api.saveSession(ok(w.cancelWorkoutSession(session(id)))));assert.deepEqual(ok(await f.api.listSessionHistory()).map(s=>s.id),['session-a','session-b']);
});
test('storage namespaces and schema envelopes keep development data separate from real records',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));assert.deepEqual(ok(await f.service('developmentDemo').listTemplates()),[]);
 const state=stateIn(f);assert.equal(state.schemaVersion,1);assert.equal(state.mode,'real');assert.deepEqual(state.units,{weight:'g',duration:'ms',distance:'mm'});assert.equal(state.revision,1);
 assert.equal(f.data.get(f.key),undefined);assert.equal(ok(await f.repository().loadRecoveryCandidate()),null);
});
test('revision comparison rejects stale low-level saves without changing the committed pointer',async()=>{
 const f=fixture();ok(await f.api.saveTemplate(template()));const before=new Map(f.data);const stale={...w.initialWorkoutState('real'),revision:1};bad(await f.repository().save(stale,0),'conflict');assert.deepEqual(f.data,before);
 bad(await f.repository().save({...stateIn(f),revision:5},1),'conflict');
});
test('a slot write failure leaves the previous committed snapshot readable and the queue usable',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template())),head=f.data.get(f.key+'/head');f.hooks({beforeWrite:(key)=>{if(key.endsWith('/b'))throw Error('write failed');}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Failed',T1))),'storageUnavailable');assert.equal(f.data.get(f.key+'/head'),head);f.hooks();assert.equal(ok(await f.service().loadTemplate(old.id)).name,'Strength');
 ok(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Success',T1))));
});
test('a pointer write failure never exposes an uncommitted staged snapshot',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));f.hooks({beforeWrite:(key,value)=>{if(key.endsWith('/head')&&JSON.parse(value).revision===2)throw Error('commit failed');}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Staged only',T1))),'storageUnavailable');assert.equal(JSON.parse(f.data.get(f.key+'/b')).templates[0].name,'Staged only');
 f.hooks();assert.equal(ok(await f.service().loadTemplate(old.id)).name,'Strength');assert.equal(positionIn(f).revision,1);
});
test('an exception after pointer persistence remains uncertain because readback can be cached',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));f.hooks({afterWrite:(key,value)=>{if(key.endsWith('/head')&&JSON.parse(value).revision===2)throw Error('late error');}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Committed',T1))),'writeUncertain');f.hooks();bad(await f.api.loadTemplate(old.id),'writeUncertain');bad(await f.service().saveTemplate(template('blocked')),'writeUncertain');assert.equal(positionIn(f).revision,2);
 // Simulate a fresh process/native port, not a new service over the old cache.
 const fresh=createKeyValueWorkoutRepository({getItem:async key=>f.data.get(key)??null,setItem:async(key,value)=>{f.data.set(key,value);}},'real');
 assert.equal(ok(await fresh.load()).templates[0].name,'Committed');
});
test('an unresolvable commit acknowledgement returns writeUncertain and requires reload, without duplicate data',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));let block=false;f.hooks({afterWrite:(key,value)=>{if(key.endsWith('/head')&&JSON.parse(value).revision===2){block=true;throw Error('late');}},beforeRead:()=>{if(block)throw Error('offline');}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Maybe committed',T1))),'writeUncertain');f.hooks();bad(await f.api.loadTemplate(old.id),'writeUncertain');assert.equal(stateIn(f).templates[0].name,'Maybe committed');assert.equal(stateIn(f).templates.length,1);
});
test('interruption of the first write preserves a durable empty marker and supports a safe retry',async()=>{
 const f=fixture();f.hooks({beforeWrite:(key,value)=>{if(key.endsWith('/head')&&JSON.parse(value).revision===1)throw Error('first commit failed');}});
 bad(await f.api.saveTemplate(template()),'storageUnavailable');assert.deepEqual(positionIn(f),{schemaVersion:1,slot:null,revision:0});assert.ok(f.data.has(f.key+'/a'));
 f.hooks();assert.deepEqual(ok(await f.service().listTemplates()),[]);ok(await f.api.saveTemplate(template()));assert.equal(positionIn(f).revision,1);
});
test('corrupt current data is never reset, truncated or silently replaced by the older recovery candidate',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));ok(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Newest',T1))));const head=positionIn(f),corrupt='{broken';f.data.set(f.key+'/'+head.slot,corrupt);
 const writes=f.events.length;bad(await f.api.listTemplates(),'corruptData');bad(await f.api.saveTemplate(template('new')),'corruptData');assert.equal(f.events.length,writes);assert.equal(f.data.get(f.key+'/'+head.slot),corrupt);
 const recovery=ok(await f.repository().loadRecoveryCandidate());assert.equal(recovery.templates[0].name,'Strength');assert.equal(recovery.revision,1);assert.equal(f.data.get(f.key+'/'+head.slot),corrupt);
});
test('missing or malformed commit pointers preserve raw snapshots and report corruption instead of an empty catalog',async()=>{
 for(const pointer of [null,'{broken',JSON.stringify({schemaVersion:1,slot:'a',revision:999})]){
  const f=fixture();ok(await f.api.saveTemplate(template()));if(pointer===null)f.data.delete(f.key+'/head');else f.data.set(f.key+'/head',pointer);const snapshot=new Map(f.data);bad(await f.api.listTemplates(),'corruptData');bad(await f.api.saveTemplate(template('new')),'corruptData');assert.deepEqual(f.data,snapshot);
 }
});
test('future head/state schemas and unsupported data survive read and mutation attempts verbatim',async()=>{
 for(const target of ['head','state']){
  const f=fixture();ok(await f.api.saveTemplate(template()));const head=positionIn(f),key=f.key+'/'+(target==='head'?'head':head.slot),value=JSON.parse(f.data.get(key));value.schemaVersion=2;const raw=JSON.stringify(value);f.data.set(key,raw);const snapshot=new Map(f.data);
  bad(await f.api.listTemplates(),'unsupportedSchema');bad(await f.api.saveTemplate(template('new')),'unsupportedSchema');assert.deepEqual(f.data,snapshot);
 }
});
test('invalid persisted sets, duplicate IDs, units and collection order are rejected without partial salvage',async()=>{
 for(const corrupt of [state=>{state.templates[0].exercises[0].plannedSets[0].targetWeight=-1;},state=>{state.templates.push(state.templates[0]);},state=>{state.units.weight='kg';},state=>{state.templates[0].exercises[0].order=5;}]){
  const f=fixture();ok(await f.api.saveTemplate(plan()));const head=positionIn(f),value=stateIn(f);corrupt(value);const raw=JSON.stringify(value);f.data.set(f.key+'/'+head.slot,raw);const writes=f.events.length;bad(await f.api.listTemplates(),'corruptData');bad(await f.api.deleteTemplate('template-one'),'corruptData');assert.equal(f.events.length,writes);assert.equal(f.data.get(f.key+'/'+head.slot),raw);
 }
});
test('read failures and initial empty/recovery reads are explicit and never perform seeding writes',async()=>{
 const f=fixture();assert.deepEqual(ok(await f.api.listTemplates()),[]);assert.deepEqual(ok(await f.api.listSessionHistory()),[]);assert.equal(ok(await f.repository().loadRecoveryCandidate()),null);assert.equal(f.events.length,0);
 f.hooks({beforeRead:()=>{throw Error('unavailable');}});bad(await f.api.listTemplates(),'storageUnavailable');bad(await f.api.saveTemplate(template()),'storageUnavailable');assert.equal(f.events.length,0);
});
test('a store that drops the staged write cannot advance the commit pointer or acknowledge success',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template())),rawHead=f.data.get(f.key+'/head');f.hooks({afterWrite:key=>{if(key.endsWith('/b'))f.data.delete(key);}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Lost stage',T1))),'storageUnavailable');assert.equal(f.data.get(f.key+'/head'),rawHead);f.hooks();assert.equal(ok(await f.api.loadTemplate(old.id)).name,'Strength');
});
test('cached new pointers after native failure never authorize a subsequent write over durable history',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template())),durableHead=f.data.get(f.key+'/head');let cachedHead;
 const port={getItem:async key=>key===f.key+'/head'&&cachedHead!==undefined?cachedHead:f.data.get(key)??null,setItem:async(key,value)=>{
  if(key===f.key+'/head'&&JSON.parse(value).revision===2){cachedHead=value;throw Error('native manifest failed after cache update');}f.data.set(key,value);
 }};
 const repository=createKeyValueWorkoutRepository(port,'real'),api=w.createWorkoutService({...repository,identity:'cached-native-failure'},catalog,{now:()=>T1,nextId:()=> 'fresh-id'});
 bad(await api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Not durable',T1))),'writeUncertain');
 const before=new Map(f.data);bad(await api.saveTemplate(template('blocked')),'writeUncertain');bad(await createKeyValueWorkoutRepository(port,'real').load(),'writeUncertain');assert.deepEqual(f.data,before);
 assert.equal(f.data.get(f.key+'/head'),durableHead);assert.equal(ok(await repository.loadRecoveryCandidate()).templates[0].name,'Strength');
 const freshPort={getItem:async key=>f.data.get(key)??null,setItem:async(key,value)=>{f.data.set(key,value);}};
 assert.equal(ok(await createKeyValueWorkoutRepository(freshPort,'real').load()).templates[0].name,'Strength');
});
test('a pointer that was not replaced despite a fulfilled write is uncertain and cannot invite further writes',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template())),head=f.data.get(f.key+'/head');f.hooks({afterWrite:(key,value)=>{if(key.endsWith('/head')&&JSON.parse(value).revision===2)f.data.set(key,head);}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Not committed',T1))),'writeUncertain');f.hooks();bad(await f.api.saveTemplate(template('blocked')),'writeUncertain');assert.equal(f.data.get(f.key+'/head'),head);
});
test('failed staged data is never visible even when the slot value was written before an error',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));f.hooks({afterWrite:key=>{if(key.endsWith('/b'))throw Error('late staging failure');}});
 bad(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Uncommitted',T1))),'storageUnavailable');f.hooks();assert.equal(ok(await f.api.loadTemplate(old.id)).name,'Strength');ok(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Retry',T1))));
});
test('new models reject malformed JSON shapes, unknown tracking modes and self-referencing session provenance',()=>{
 for(const value of [null,undefined,[],3,'text',{},true]){bad(w.parseWorkoutTemplate(value));bad(w.parseWorkoutSession(value));bad(w.parsePlannedSet(value));bad(w.parseCompletedSet(value,'reps'));}
 bad(w.parseCompletedSet({id:'set',order:0,reps:1},'unsupported'),'invalidSet');bad(w.parsePlannedSet({id:'set',order:0},'unsupported'),'invalidSet');
 const original=clone(session());original.templateId=original.id;bad(w.parseWorkoutSession(original),'invalidSession');
});
test('actual optional/zero/exact weights and time/distance survive the persisted JSON round trip',async()=>{
 const f=fixture();let value=session();
 value=ok(w.recordCompletedSet(value,'session-exercise',{id:'omitted',reps:8}));
 value=ok(w.recordCompletedSet(value,'session-exercise',{id:'zero',reps:0,weight:ok(w.weightFromKilograms('0'))}));
 value=ok(w.recordCompletedSet(value,'session-exercise',{id:'exact',reps:6,weight:ok(w.weightFromKilograms('62.125'))}));
 value=ok(w.addSessionExercise(value,{id:'carry',exerciseId:'farmers-walk'},catalog));
 value=ok(w.recordCompletedSet(value,'carry',{id:'timed-distance',duration:ok(w.durationFromSeconds('30.125')),distance:ok(w.distanceFromMeters('40.5'))}));
 ok(await f.api.saveSession(value));const loaded=ok(await f.service().loadSession(value.id));assert.deepEqual(loaded,value);
 const sets=stateIn(f).sessions[0].exercises[0].sets;assert.equal('weight'in sets[0],false);assert.equal(sets[1].weight,0);assert.equal(sets[2].weight,62125);
 assert.equal(loaded.exercises[1].sets[0].duration,30125);assert.equal(loaded.exercises[1].sets[0].distance,40500);
});
test('set capacity returns an explicit failure without truncating previous planned or actual sets',()=>{
 const full=clone(plan());full.exercises[0].plannedSets=Array.from({length:w.workoutLimits.sets},(_,order)=>({id:'p-'+order,order,targetReps:1}));
 const planned=ok(w.parseWorkoutTemplate(full));bad(w.addPlannedSet(planned,'planned-exercise',{id:'extra',targetReps:1},T1,catalog),'limitExceeded');assert.equal(planned.exercises[0].plannedSets.length,200);
 const active=clone(session());active.exercises[0].sets=Array.from({length:w.workoutLimits.sets},(_,order)=>({id:'a-'+order,order,reps:1}));const parsed=ok(w.parseWorkoutSession(active));
 bad(w.recordCompletedSet(parsed,'session-exercise',{id:'extra',reps:1}),'limitExceeded');assert.equal(parsed.exercises[0].sets.length,200);
});
test('an empty marker cannot conceal later committed slots or incompatible staged data',async()=>{
 const f=fixture(),old=ok(await f.api.saveTemplate(template()));ok(await f.api.updateTemplate(old,ok(w.renameWorkoutTemplate(old,'Latest',T1))));
 f.data.set(f.key+'/head',JSON.stringify({schemaVersion:1,slot:null,revision:0}));const snapshot=new Map(f.data);bad(await f.api.listTemplates(),'corruptData');bad(await f.api.saveTemplate(template('new')),'corruptData');assert.deepEqual(f.data,snapshot);
 const fresh=fixture();fresh.data.set(fresh.key+'/head',JSON.stringify({schemaVersion:1,slot:null,revision:0}));fresh.data.set(fresh.key+'/a','{bad');bad(await fresh.api.listTemplates(),'corruptData');
});
