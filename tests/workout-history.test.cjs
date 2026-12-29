'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.join(process.env.CHEBUFIT_BUILD,p)),w=load('features/workouts/index.js');
const {exerciseCatalog:catalog}=load('application/workouts/exerciseCatalog.js');
const {createKeyValueWorkoutRepository}=load('infrastructure/workouts/KeyValueWorkoutRepository.js');
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r.value;},bad=(r,error)=>{assert.equal(r.ok,false,JSON.stringify(r));if(error)assert.equal(r.error,error);};
const clone=v=>JSON.parse(JSON.stringify(v)),date=(day,time='10:00:00.000')=>`2026-01-${String(day).padStart(2,'0')}T${time}Z`,plus=(d,ms)=>new Date(Date.parse(d)+ms).toISOString();let seq=0,fixtures=0;
function row(exerciseId='russian-twist',sets=[{reps:8,weight:12500}],trackingType=catalog.getById(exerciseId)?.trackingType??'reps'){
 return {id:'row-'+(++seq),exerciseId,order:0,trackingType,plannedSets:[],notes:'Frozen notes',sets:sets.map((s,order)=>({id:'result-'+(++seq),order,...s}))};
}
function session(id,day=1,rows=[row()],patch={}){
 return ok(w.parseWorkoutSession({id,name:'Frozen workout',templateId:'template-a',status:'completed',startedAt:date(day),completedAt:plus(date(day),60000),exercises:rows.map((r,order)=>({...r,order})),...patch}));
}
function managed(source,skips=1){
 const s=clone(source);s.execution={schemaVersion:1,restDuration:90000,timer:null,exercises:s.exercises.map(r=>{
  r.plannedSets=Array.from({length:r.sets.length+skips},(_,order)=>({id:'plan-'+(++seq),order,...(r.trackingType==='duration'?{targetDuration:999000}:{targetReps:999,targetWeight:999000})}));
  return {exerciseInstanceId:r.id,sets:r.plannedSets.map((p,i)=>({id:p.id,order:i,source:'planned',...(i<r.sets.length?{status:'completed',resultSetId:r.sets[i].id}:{status:'skipped',skippedAt:s.completedAt})}))};
 })};return ok(w.parseWorkoutSession(s));
}
function fixture(lookup=catalog,idSource){
 const data=new Map(),events=[],identity='history-fixture-'+(++fixtures);let clock='2026-06-01T10:00:00.000Z',ids=0,beforeWrite,afterWrite,beforeRead;
 const port=()=>({getItem:async k=>{if(beforeRead)await beforeRead(k);return data.get(k)??null;},setItem:async(k,v)=>{events.push({key:k,value:v});if(beforeWrite)await beforeWrite(k,v);data.set(k,v);if(afterWrite)await afterWrite(k,v);}}),storage=port();
 const repository=p=>({...createKeyValueWorkoutRepository(p??storage,'real'),identity}),apiFor=(p=storage,l=lookup)=>w.createWorkoutService(repository(p),l,{now:()=>clock,nextId:()=>idSource?idSource():identity+'-id-'+(++ids)}),api=apiFor();
 return {data,events,storage,api,repository,apiFor,freshApi:()=>apiFor(port()),key:'@chebufit/workouts/real',clock:v=>clock=v,ids:()=>ids,hooks:o=>{beforeWrite=o?.beforeWrite;afterWrite=o?.afterWrite;beforeRead=o?.beforeRead;},async seed(sessions,templates=[]){ok(await repository().save({...w.initialWorkoutState('real'),revision:1,sessions,templates},0));}};
}
const progress=(sessions,id='russian-twist',query={})=>ok(w.calculateExerciseProgress(sessions,id,query)).groups;
const group=(sessions,id='russian-twist',query={})=>progress(sessions,id,query)[0];
const request=(sourceSessionId='source',requestId='repeat-one',useCompletedSetsAsTargets=true)=>({sourceSessionId,requestId,useCompletedSetsAsTargets,confirmed:true});
const currentState=f=>{const head=JSON.parse(f.data.get(f.key+'/head'));return JSON.parse(f.data.get(f.key+'/'+head.slot));};

test('empty history/progress is read-only and does not seed storage',async()=>{const f=fixture();assert.deepEqual(ok(await f.api.listWorkoutHistory()),[]);assert.deepEqual(ok(await f.api.getExerciseProgress('push-up')).groups,[]);assert.equal(f.events.length,0);assert.equal(f.data.size,0);});
test('history defaults to completed newest-first; oldest-first is deterministic at tied timestamps',async()=>{
 const f=fixture();await f.seed([session('b'),session('z',2),session('a')]);assert.deepEqual(ok(await f.api.listWorkoutHistory()).map(s=>s.id),['z','a','b']);assert.deepEqual(ok(await f.api.listWorkoutHistory({order:'oldestFirst'})).map(s=>s.id),['a','b','z']);
});
test('history status filter supports cancellations without changing the legacy history API',async()=>{
 const f=fixture(),cancel=session('cancel',2,[],{status:'cancelled',completedAt:undefined,cancelledAt:plus(date(2),5000)}),active=session('active',3,[row()],{status:'inProgress',completedAt:undefined});await f.seed([session('done'),cancel,active]);
 assert.deepEqual(ok(await f.api.listWorkoutHistory()).map(s=>s.id),['done']);assert.deepEqual(ok(await f.api.listWorkoutHistory({status:'allTerminal'})).map(s=>s.id),['cancel','done']);assert.equal(ok(await f.api.listWorkoutHistory({status:'cancelled'}))[0].status,'cancelled');assert.equal(ok(await f.api.listSessionHistory()).length,2);bad(await f.api.getWorkoutHistoryDetails('active'),'notFound');
});
test('date-only bounds include both UTC endpoints and do not use device local time',()=>{
 const a=session('a',1,[row()],{startedAt:date(1,'00:00:00.000')}),b=session('b',1,[row()],{startedAt:date(1,'23:59:59.999'),completedAt:date(2,'00:00:00.000')}),c=session('c',2);
 assert.deepEqual(ok(w.selectWorkoutHistory([a,b,c],{from:'2026-01-01',to:'2026-01-01',order:'oldestFirst'})).map(s=>s.id),['a','b']);assert.deepEqual(ok(w.selectWorkoutHistory([a,b,c],{from:b.startedAt,to:b.startedAt})).map(s=>s.id),['b']);
});
test('invalid dates, ranges, identifiers, sort/status and unknown query fields fail explicitly',()=>{
 for(const query of [{from:'2026-02-30'},{from:'2026-01-01T00:00:00Z'},{to:null},{from:''}])bad(w.selectWorkoutHistory([] ,query),'invalidTimestamp');
 for(const query of [{from:'2026-01-02',to:'2026-01-01'},{order:'random'},{status:'inProgress'},{offset:1},null])bad(w.selectWorkoutHistory([],query),'invalidValue');for(const query of [{exerciseId:'EX-001'},{templateId:'bad/id'}])bad(w.selectWorkoutHistory([],query),'invalidId');
});
test('exercise and template filters combine and retain all-skipped exercise membership',async()=>{
 const f=fixture(),s=managed(session('a',1,[row('push-up',[]),row()]));await f.seed([s,session('b',2,[row()],{templateId:'other'})]);
 assert.deepEqual(ok(await f.api.listWorkoutHistory({exerciseId:'push-up',templateId:'template-a'})).map(s=>s.id),['a']);assert.deepEqual(ok(await f.api.listWorkoutHistory({templateId:'missing'})),[]);
});
test('managed details expose actual metrics, skipped slots, date, status and stable duration',async()=>{
 const f=fixture(),s=managed(session('source',1,[row('russian-twist',[{reps:3,weight:12125,completedAt:plus(date(1),1000)}]),row('farmers-walk',[{duration:30125,distance:20500}])]));await f.seed([s]);const d=ok(await f.api.getWorkoutHistoryDetails(s.id));
 assert.equal(d.durationMs,60000);assert.equal(d.completedAt,s.completedAt);assert.equal(d.status,'completed');assert.equal(d.completedSetCount,2);assert.equal(d.performedExerciseCount,2);assert.equal(d.skippedSetCount,2);assert.equal(d.unresolvedSetCount,0);assert.equal(d.executionCoverage,'tracked');assert.equal(d.exercises[0].completedSets[0].weight,12125);assert.equal(d.exercises[1].completedSets[0].duration,30125);assert.equal(d.exercises[1].completedSets[0].distance,20500);assert.equal(d.exercises[0].skippedSets[0].skippedAt,s.completedAt);assert.equal(d.externalLoadVolume.gramRepetitions,'36375');
});
test('legacy missing timing/skipping metadata remains unknown rather than fabricated',async()=>{
 const f=fixture(),s=session('legacy'),cancel=session('old-cancel',2,[row()],{status:'cancelled',completedAt:undefined});await f.seed([s,cancel]);const d=ok(await f.api.getWorkoutHistoryDetails('legacy'));assert.equal(d.skippedSetCount,null);assert.equal(d.unresolvedSetCount,null);assert.equal(d.exercises[0].skippedSets,null);assert.equal(d.exercises[0].completedSets[0].completedAt,undefined);assert.equal(ok(await f.api.getWorkoutHistoryDetails('old-cancel')).durationMs,null);
});
test('missing/changed catalog references never hide history or reinterpret its tracking snapshot',async()=>{
 const source=session('source'),none={getById:()=>null},changed={getById:id=>({...catalog.getById(id),trackingType:'duration'})},f=fixture(none);await f.seed([source]);const d=ok(await f.api.getWorkoutHistoryDetails('source'));assert.equal(d.exercises[0].catalogAvailable,false);assert.equal(d.exercises[0].currentCatalogName,null);assert.equal(d.exercises[0].trackingType,'weightReps');assert.equal(ok(await f.api.getExerciseProgress('russian-twist')).groups[0].totalCompletedSets,1);
 const changedDetails=ok(await f.apiFor(f.storage,changed).getWorkoutHistoryDetails('source'));assert.equal(changedDetails.exercises[0].catalogTrackingChanged,true);assert.equal(changedDetails.exercises[0].trackingType,'weightReps');
});
test('template edits and deletion cannot rewrite history name, results or filtering',async()=>{
 const f=fixture(),template=ok(w.createWorkoutTemplate({id:'template-a',name:'Before',createdAt:date(1)})),s=session('source');await f.seed([s],[template]);const renamed=ok(w.renameWorkoutTemplate(template,'After',date(2)));ok(await f.api.updateTemplate(template,renamed));let d=ok(await f.api.getWorkoutHistoryDetails('source'));assert.equal(d.name,'Frozen workout');assert.equal(d.currentTemplateName,'After');ok(await f.api.deleteTemplate(template.id));d=ok(await f.api.getWorkoutHistoryDetails('source'));assert.equal(d.templateAvailable,false);assert.equal(d.currentTemplateName,null);assert.equal(d.name,'Frozen workout');assert.equal(ok(await f.api.listWorkoutHistory({templateId:'template-a'})).length,1);assert.deepEqual(ok(await f.api.loadSession('source')),s);
});
test('unnamed legacy history does not claim the current template name was historical',async()=>{
 const f=fixture(),t=ok(w.createWorkoutTemplate({id:'template-a',name:'Current only',createdAt:date(1)}));await f.seed([session('legacy',1,[row()],{name:undefined})],[t]);const d=ok(await f.api.getWorkoutHistoryDetails('legacy'));assert.equal(d.name,null);assert.equal(d.currentTemplateName,'Current only');
});
test('history query results are detached/frozen and never duplicate persisted history',async()=>{
 const f=fixture();await f.seed([managed(session('source'))]);const before=JSON.stringify([...f.data]),writes=f.events.length;const d=ok(await f.api.getWorkoutHistoryDetails('source'));assert.throws(()=>d.exercises[0].completedSets.push({}),TypeError);ok(await f.api.listWorkoutHistory());ok(await f.api.getExerciseProgress('russian-twist'));ok(await f.api.prepareWorkoutRepeat('source',true));assert.equal(f.events.length,writes);assert.equal(JSON.stringify([...f.data]),before);
});
test('queries snapshot caller filters/rules before awaiting repository reads',async()=>{
 const f=fixture();await f.seed([session('a'),session('b',2)]);const q={from:'2026-01-02'},p={from:'2026-01-02'};const h=f.api.listWorkoutHistory(q),g=f.api.getExerciseProgress('russian-twist',p);q.from='2026-01-01';p.from='2026-01-01';assert.equal(ok(await h).length,1);assert.equal(ok(await g).groups[0].totalCompletedSets,1);
});
test('unknown history IDs and invalid detail IDs produce explicit failures',async()=>{const f=fixture();bad(await f.api.getWorkoutHistoryDetails('missing'),'notFound');bad(await f.api.getWorkoutHistoryDetails('bad/id'),'invalidId');bad(await f.api.prepareWorkoutRepeat('missing'),'notFound');});
test('progress calculates last/max weight, repetitions, sets and chronological weight observations',()=>{
 const first=session('a',1,[row('russian-twist',[{reps:3,weight:12125},{reps:7}])]),last=session('b',2,[row('russian-twist',[{reps:10,weight:10000},{reps:20}])]),g=group([last,first]);assert.equal(g.lastRecordedWeight.weightGrams,10000);assert.equal(g.maximumRecordedWeight,12125);assert.equal(g.maximumRepetitions,20);assert.equal(g.totalCompletedSets,4);assert.equal(g.totalRepetitions,'40');assert.deepEqual(g.weightProgression.map(p=>p.weightGrams),[12125,10000]);assert.equal(g.weightProgression[0].source.recordedAt,null);
});
test('last weight follows actual set timestamps, with deterministic legacy fallback',()=>{
 const s=session('source',1,[row('russian-twist',[{reps:1,weight:5000,completedAt:plus(date(1),2000)},{reps:1,weight:1000,completedAt:plus(date(1),1000)}])]);const g=group([s]);assert.deepEqual(g.weightProgression.map(p=>p.weightGrams),[1000,5000]);assert.equal(g.lastRecordedWeight.source.recordedAt,plus(date(1),2000));
});
test('frequency counts distinct completed workouts and UTC dates, not sets or duplicate exercise rows',()=>{
 const a=session('a',1,[row(),row()]),b=session('b',1),c=session('c',2),g=group([a,b,c]);assert.equal(g.totalCompletedSets,4);assert.equal(g.frequency.completedWorkouts,3);assert.equal(g.frequency.activeUtcDates,2);assert.deepEqual(g.frequency.byUtcDate,[{date:'2026-01-01',workouts:2},{date:'2026-01-02',workouts:1}]);
});
test('cancelled/active results are excluded from progress and personal records',()=>{
 const cancel=session('c',2,[row('russian-twist',[{reps:999,weight:999000}])],{status:'cancelled',completedAt:undefined,cancelledAt:plus(date(2),60000)}),active=session('i',3,[row()],{status:'inProgress',completedAt:undefined});const g=group([session('a'),cancel,active]);assert.equal(g.totalCompletedSets,1);assert.equal(g.maximumRepetitions,8);assert.equal(g.frequency.completedWorkouts,1);
});
test('progress date/template filters and input validation use the same history boundary',()=>{
 const a=session('a'),b=session('b',2,[row()],{templateId:'other'});assert.equal(group([a,b],'russian-twist',{from:'2026-01-02',templateId:'other'}).totalCompletedSets,1);assert.deepEqual(progress([a,b],'push-up'),[]);bad(w.calculateExerciseProgress([],'EX-007'),'invalidId');for(const q of [{status:'cancelled'},{durationRecord:'lowerIsBetter'},{distanceRecord:true},null])bad(w.calculateExerciseProgress([],'plank',q),'invalidValue');
});
test('an all-skipped exercise has no invented weight, reps, volume, records or frequency',()=>{
 const s=managed(session('s',1,[row('push-up',[]),row()])),g=group([s],'push-up');assert.equal(g.totalCompletedSets,0);assert.equal(g.totalRepetitions,null);assert.equal(g.lastRecordedWeight,null);assert.equal(g.maximumRecordedWeight,null);assert.equal(g.externalLoadVolume.gramRepetitions,null);assert.equal(g.frequency.completedWorkouts,0);assert.equal(g.personalRecords.highestRepetitions,null);
});
test('bodyweight repetitions count as reps without inferring external body mass',()=>{
 const g=group([session('a',1,[row('push-up',[{reps:12},{reps:15}])])],'push-up');assert.equal(g.totalRepetitions,'27');assert.equal(g.externalLoadVolume.gramRepetitions,null);assert.equal(g.externalLoadVolume.setsWithoutRecordedWeight,2);assert.equal(g.personalRecords.highestRecordedWeight,null);assert.equal(g.personalRecords.highestSetExternalLoadVolume,null);
});
test('explicit external load in repetition mode is counted without adding bodyweight',()=>{
 const g=group([session('a',1,[row('push-up',[{reps:10,weight:5000}])])],'push-up');assert.equal(g.externalLoadVolume.gramRepetitions,'50000');assert.equal(g.personalRecords.highestRecordedWeight.value,5000);
});
test('duration/distance totals support both metrics and distance-only actual sets',()=>{
 const g=group([session('a',1,[row('farmers-walk',[{duration:30125,distance:20500,weight:10000},{distance:12500}])])],'farmers-walk');assert.equal(g.totalDurationMs,'30125');assert.equal(g.totalDistanceMm,'33000');assert.equal(g.totalRepetitions,null);assert.equal(g.externalLoadVolume.nonRepetitionSets,2);assert.equal(g.externalLoadVolume.gramRepetitions,null);assert.equal(g.personalRecords.highestRepetitions,null);
});
test('repetition/duration/distance totals remain exact beyond safe number aggregate range',()=>{
 const n=Number.MAX_SAFE_INTEGER,g=group([session('a',1,[row('push-up',[{reps:n},{reps:n}])])],'push-up'),timed=group([session('b',1,[row('plank',[{duration:n,distance:n},{duration:n,distance:n}])])],'plank');assert.equal(g.totalRepetitions,(BigInt(n)*2n).toString());assert.equal(timed.totalDurationMs,(BigInt(n)*2n).toString());assert.equal(timed.totalDistanceMm,(BigInt(n)*2n).toString());
});
test('external-load volume uses exact grams times reps and excludes skipped/unweighted sets',()=>{
 const s=managed(session('a',1,[row('russian-twist',[{reps:3,weight:12125},{reps:5,weight:500},{reps:100}])]),2),g=group([s]);assert.equal(g.externalLoadVolume.gramRepetitions,'38875');assert.equal(ok(w.formatRecordedExternalLoadVolume(g.externalLoadVolume.gramRepetitions)),'38.875');assert.equal(g.externalLoadVolume.contributingSets,2);assert.equal(g.externalLoadVolume.setsWithoutRecordedWeight,1);assert.equal(g.externalLoadVolume.kind,'recordedExternalLoad');assert.equal(g.externalLoadVolume.totalPhysicalTrainingVolumeAvailable,false);
});
test('zero recorded load or zero repetitions is measured zero, distinct from absent weights',()=>{
 const g=group([session('a',1,[row('russian-twist',[{reps:5,weight:0},{reps:0,weight:5000},{reps:10}])])]);assert.equal(g.externalLoadVolume.gramRepetitions,'0');assert.equal(g.externalLoadVolume.contributingSets,2);assert.equal(g.externalLoadVolume.setsWithoutRecordedWeight,1);assert.equal(g.maximumRecordedWeight,5000);
});
test('large per-set products and sums do not lose decimal precision or overflow numbers',()=>{
 const n=Number.MAX_SAFE_INTEGER,g=group([session('a',1,[row('russian-twist',[{reps:n,weight:n},{reps:n,weight:n}])])]);assert.equal(g.externalLoadVolume.gramRepetitions,(BigInt(n)*BigInt(n)*2n).toString());assert.equal(g.personalRecords.highestSetExternalLoadVolume.value,(BigInt(n)*BigInt(n)).toString());assert.doesNotThrow(()=>JSON.stringify(g));
});
test('volume formatting validates canonical exact integers and keeps three-decimal resolution',()=>{
 for(const [input,out]of [['0','0'],['1','0.001'],['10','0.01'],['1000','1'],['12125','12.125']])assert.equal(ok(w.formatRecordedExternalLoadVolume(input)),out);for(const value of ['-1','-0','01','1.1','1e3','',null,'1'.repeat(65)])bad(w.formatRecordedExternalLoadVolume(value),'invalidValue');
});
test('numeric PRs return actual values, earliest tied source and tie count',()=>{
 const a=session('a',1,[row('russian-twist',[{reps:12,weight:10000}])]),b=session('b',2,[row('russian-twist',[{reps:12,weight:10000}])]),g=group([b,a]);assert.equal(g.personalRecords.highestRecordedWeight.value,10000);assert.equal(g.personalRecords.highestRecordedWeight.firstAchieved.sessionId,'a');assert.equal(g.personalRecords.highestRecordedWeight.matchingSetCount,2);assert.equal(g.personalRecords.highestRepetitions.value,12);assert.equal(g.personalRecords.highestSetExternalLoadVolume.unit,'gram-repetitions');
});
test('per-set volume record compares integer magnitudes rather than strings or total workout volume',()=>{
 const g=group([session('a',1,[row('russian-twist',[{reps:1,weight:900},{reps:100,weight:100},{reps:1,weight:900}])])]);assert.equal(g.personalRecords.highestSetExternalLoadVolume.value,'10000');assert.equal(g.personalRecords.highestSetExternalLoadVolume.matchingSetCount,1);
});
test('duration/distance PRs require explicit higher-is-better meaning and stay independent',()=>{
 const s=session('a',1,[row('plank',[{duration:30000},{duration:60000,distance:2000},{distance:3000}])]),none=group([s],'plank'),duration=group([s],'plank',{durationRecord:'higherIsBetter'}),both=group([s],'plank',{durationRecord:'higherIsBetter',distanceRecord:'higherIsBetter'});assert.equal(none.personalRecords.longestDuration,null);assert.equal(none.personalRecords.longestDistance,null);assert.equal(duration.personalRecords.longestDuration.value,60000);assert.equal(duration.personalRecords.longestDistance,null);assert.equal(both.personalRecords.longestDistance.value,3000);
});
test('same canonical exercise with incompatible historical tracking types has separate progress/PR groups',()=>{
 const a=session('a',1,[row('push-up',[{reps:12,weight:10000}],'weightReps')]),b=session('b',2,[row('push-up',[{reps:20}],'reps')]),c=session('c',3,[row('push-up',[{duration:90000,weight:20000}],'duration')]),groups=progress([a,b,c],'push-up',{durationRecord:'higherIsBetter'});assert.deepEqual(groups.map(g=>g.trackingType),['weightReps','reps','duration']);assert.equal(groups[0].maximumRepetitions,12);assert.equal(groups[1].maximumRecordedWeight,null);assert.equal(groups[2].maximumRepetitions,null);assert.equal(groups[2].personalRecords.longestDuration.value,90000);assert.equal(groups[0].personalRecords.longestDuration,null);
});
test('progress outputs and source references are deeply frozen JSON projections',()=>{
 const g=group([session('a')]);assert.ok(Object.isFrozen(g.personalRecords.highestRecordedWeight.firstAchieved));assert.throws(()=>g.weightProgression[0].weightGrams=99,TypeError);assert.deepEqual(JSON.parse(JSON.stringify(g)).totalRepetitions,'8');
});
test('preview repeat is read-only, opt-in for targets and excludes skipped slots',async()=>{
 const f=fixture(),s=managed(session('source',1,[row('russian-twist',[{reps:3,weight:12125},{reps:8}]),row('push-up',[])]),2);await f.seed([s]);const before=JSON.stringify([...f.data]),writes=f.events.length,plain=ok(await f.api.prepareWorkoutRepeat('source')),targets=ok(await f.api.prepareWorkoutRepeat('source',true));assert.equal(plain.exercises[0].sets.length,2);assert.deepEqual(plain.exercises[0].sets[0].targets,{});assert.equal(targets.exercises[0].sets[0].targets.targetWeight,12125);assert.equal(targets.exercises[0].sets[1].targets.targetWeight,undefined);assert.equal(targets.exercises[1].sets.length,0);assert.equal(f.events.length,writes);assert.equal(f.ids(),0);assert.equal(JSON.stringify([...f.data]),before);
});
test('repeat target ordering follows execution slots even when actual results were recorded out of order',()=>{
 const base=managed(session('source',1,[row('russian-twist',[{reps:3},{reps:9}])]),0),s=clone(base),slots=s.execution.exercises[0].sets;[slots[0].resultSetId,slots[1].resultSetId]=[slots[1].resultSetId,slots[0].resultSetId];assert.deepEqual(ok(w.prepareWorkoutRepeat(ok(w.parseWorkoutSession(s)),true)).exercises[0].sets.map(s=>s.targets.targetReps),[9,3]);
});
test('confirmed repeat creates one fresh active session without changing history or templates',async()=>{
 const f=fixture(),source=managed(session('source',1,[row(),row('push-up',[{reps:12}])]),1);await f.seed([source]);const before=ok(await f.api.loadSession('source')),started=ok(await f.api.startWorkoutRepeat(request()));assert.equal(started.id,'repeat-one');assert.equal(started.status,'inProgress');assert.deepEqual(started.exercises.map(e=>e.exerciseId),source.exercises.map(e=>e.exerciseId));assert.ok(started.exercises.every(e=>e.sets.length===0));assert.equal(started.execution.timer,null);assert.equal(started.execution.restDuration,90000);assert.ok(started.execution.exercises.flatMap(e=>e.sets).every(s=>s.status==='pending'));assert.deepEqual(started.repeat,{schemaVersion:1,sourceSessionId:'source',useCompletedSetsAsTargets:true});assert.deepEqual(ok(await f.api.loadSession('source')),before);assert.deepEqual(ok(await f.api.listTemplates()),[]);assert.notEqual(started.exercises[0].id,source.exercises[0].id);assert.notEqual(started.exercises[0].plannedSets[0].id,source.exercises[0].plannedSets[0].id);
});
test('target-free repeat keeps only completed-set count and no old targets or results',async()=>{
 const f=fixture();await f.seed([managed(session('source'),3)]);const s=ok(await f.api.startWorkoutRepeat(request('source','repeat',false)));assert.equal(s.exercises[0].plannedSets.length,1);assert.deepEqual(Object.keys(s.exercises[0].plannedSets[0]).sort(),['id','order']);assert.deepEqual(s.exercises[0].sets,[]);
});
test('repetition, duration and distance repeat targets preserve exact units and absent weights',async()=>{
 const f=fixture();await f.seed([session('source',1,[row('push-up',[{reps:0}]),row('farmers-walk',[{duration:30125,distance:20500},{distance:12000}])])]);const s=ok(await f.api.startWorkoutRepeat(request()));assert.equal(s.exercises[0].plannedSets[0].targetReps,0);assert.equal(s.exercises[0].plannedSets[0].targetWeight,undefined);assert.equal(s.exercises[1].plannedSets[0].targetDuration,30125);assert.equal(s.exercises[1].plannedSets[0].targetDistance,20500);assert.equal(s.exercises[1].plannedSets[1].targetDuration,undefined);
});
test('repeat still works after template rename/deletion and uses frozen exercise order/notes',async()=>{
 const f=fixture(),t=ok(w.createWorkoutTemplate({id:'template-a',name:'Old',createdAt:date(1)})),s=session('source',1,[row('push-up'),row('plank',[{duration:5000}])]);await f.seed([s],[t]);ok(await f.api.updateTemplate(t,ok(w.renameWorkoutTemplate(t,'Changed',date(2)))));ok(await f.api.deleteTemplate(t.id));const repeated=ok(await f.api.startWorkoutRepeat(request()));assert.equal(repeated.name,s.name);assert.equal(repeated.templateId,'template-a');assert.deepEqual(repeated.exercises.map(e=>[e.exerciseId,e.notes]),s.exercises.map(e=>[e.exerciseId,e.notes]));
});
test('repeat requires an explicit confirmed request, stable IDs and an explicit target preference',async()=>{
 const f=fixture();await f.seed([session('source')]);const writes=f.events.length;for(const r of [{...request(),confirmed:false},{...request(),confirmed:undefined}])bad(await f.api.startWorkoutRepeat(r),'invalidTransition');for(const r of [{...request(),useCompletedSetsAsTargets:undefined},{...request(),extra:true}])bad(await f.api.startWorkoutRepeat(r),'invalidValue');for(const r of [{...request(),requestId:'source'},{...request(),requestId:'bad/id'}])bad(await f.api.startWorkoutRepeat(r),'invalidId');assert.equal(f.events.length,writes);
});
test('only completed sessions can be repeated; preview does not initialize an active session',async()=>{
 const f=fixture();await f.seed([session('active',1,[row()],{status:'inProgress',completedAt:undefined}),session('cancel',2,[row()],{status:'cancelled',completedAt:undefined})]);bad(await f.api.prepareWorkoutRepeat('active'),'invalidTransition');bad(await f.api.prepareWorkoutRepeat('cancel'),'invalidTransition');bad(await f.api.startWorkoutRepeat(request('cancel')),'conflict');assert.equal(ok(await f.api.listActiveSessions()).length,1);
});
test('cancelled history alone cannot be repeated or used as suggested targets',async()=>{const f=fixture();await f.seed([session('cancel',1,[row()],{status:'cancelled',completedAt:undefined})]);bad(await f.api.startWorkoutRepeat(request('cancel')),'invalidTransition');});
test('missing/changed catalog references block repeat without silently dropping exercises',async()=>{
 for(const lookup of [{getById:()=>null},{getById:id=>({...catalog.getById(id),trackingType:'duration'})}]){const f=fixture(lookup);await f.seed([session('source')]);const writes=f.events.length;assert.equal(ok(await f.api.prepareWorkoutRepeat('source')).exercises.length,1);bad(await f.api.startWorkoutRepeat(request()),lookup.getById('russian-twist')?'conflict':'unknownExercise');assert.equal(f.events.length,writes);assert.equal(currentState(f).sessions.length,1);}
});
test('repeated request is idempotent across services/restarts and after cancellation',async()=>{
 const f=fixture();await f.seed([session('source')]);const req=request(),first=ok(await f.api.startWorkoutRepeat(req)),writes=f.events.length;assert.deepEqual(ok(await f.freshApi().startWorkoutRepeat(req)),first);assert.equal(f.events.length,writes);const cancelled=ok(await f.api.executeActiveWorkout(first,{type:'cancel',confirmed:true},'2026-06-01T10:00:01.000Z'));assert.deepEqual(ok(await f.freshApi().startWorkoutRepeat(req)),cancelled);assert.equal(currentState(f).sessions.length,2);
});
test('request ID cannot be repurposed for another history source, target option or start API',async()=>{
 const f=fixture();await f.seed([session('source'),session('other',2)]);ok(await f.api.startWorkoutRepeat(request()));bad(await f.api.startWorkoutRepeat(request('other')),'conflict');bad(await f.api.startWorkoutRepeat(request('source','repeat-one',false)),'conflict');bad(await f.api.startActiveWorkout('template-a','repeat-one'),'conflict');
});
test('concurrent repeated intents allocate one session and competing intents respect single-active guard',async()=>{
 const f=fixture();await f.seed([session('source')]);const writes=f.events.length,req=request(),same=await Promise.all([f.api.startWorkoutRepeat(req),f.freshApi().startWorkoutRepeat(req)]);assert.ok(same.every(r=>r.ok));assert.equal(f.events.length-writes,2);assert.equal(currentState(f).sessions.length,2);bad(await f.api.startWorkoutRepeat(request('source','second')),'conflict');bad(await f.api.startSession(),'conflict');
});
test('repeat races with a legacy start through the same application serialization scope',async()=>{
 const f=fixture();await f.seed([session('source')]);const results=await Promise.all([f.api.startWorkoutRepeat(request()),f.freshApi().startSession()]);assert.equal(results.filter(r=>r.ok).length,1);assert.equal(ok(await f.api.listActiveSessions()).length,1);
});
test('new repeat identities cannot collide with historical children or global/tombstoned IDs',async()=>{
 const source=session('source'),f=fixture(catalog,()=>source.exercises[0].id);await f.seed([source]);const writes=f.events.length;bad(await f.api.startWorkoutRepeat(request()),'duplicateId');assert.equal(f.events.length,writes);const fresh=fixture();await fresh.seed([source]);bad(await fresh.api.startWorkoutRepeat(request('source',source.exercises[0].sets[0].id)),'duplicateId');const retired=ok(w.createWorkoutTemplate({id:'retired',name:'Retired',createdAt:date(1)}));ok(await fresh.api.saveTemplate(retired));ok(await fresh.api.deleteTemplate(retired.id));bad(await fresh.api.startWorkoutRepeat(request('source','retired')),'duplicateId');
});
test('invalid/backwards repeat timestamps never change source or create a new session',async()=>{
 const f=fixture();await f.seed([session('source')]);for(const time of ['invalid','2025-01-01T00:00:00.000Z']){f.clock(time);bad(await f.api.startWorkoutRepeat(request()),'invalidTimestamp');}assert.equal(currentState(f).sessions.length,1);
});
test('repeat request payload is detached before queued IO',async()=>{
 const f=fixture();await f.seed([session('source')]);const req=request(),promise=f.api.startWorkoutRepeat(req);req.sourceSessionId='wrong';req.useCompletedSetsAsTargets=false;const s=ok(await promise);assert.equal(s.repeat.sourceSessionId,'source');assert.equal(s.repeat.useCompletedSetsAsTargets,true);
});
test('ordinary repeat write failure retains source and permits one safe retry',async()=>{
 const f=fixture();await f.seed([session('source')]);const before=ok(await f.api.loadSession('source'));f.hooks({beforeWrite:()=>{throw Error('disk unavailable');}});bad(await f.api.startWorkoutRepeat(request()),'storageUnavailable');f.hooks();assert.equal(currentState(f).sessions.length,1);ok(await f.api.startWorkoutRepeat(request()));assert.deepEqual(ok(await f.api.loadSession('source')),before);assert.equal(currentState(f).sessions.length,2);
});
test('ambiguous repeat write blocks the cached port; fresh recovery replays committed identity once',async()=>{
 const f=fixture();await f.seed([session('source')]);f.hooks({afterWrite:k=>{if(k.endsWith('/head'))throw Error('ambiguous durable head');}});bad(await f.api.startWorkoutRepeat(request()),'writeUncertain');f.hooks();bad(await f.api.listWorkoutHistory(),'writeUncertain');bad(await f.api.startWorkoutRepeat(request()),'writeUncertain');const replay=ok(await f.freshApi().startWorkoutRepeat(request()));assert.equal(replay.id,'repeat-one');assert.equal(currentState(f).sessions.length,2);
});
test('new repeat provenance is optional for old schema-v1 sessions and rejects malformed/future metadata',()=>{
 const s=session('source');assert.equal(ok(w.parseWorkoutSession(s)).repeat,undefined);for(const repeat of [{schemaVersion:1,sourceSessionId:'source',useCompletedSetsAsTargets:true},{schemaVersion:1,sourceSessionId:'other',useCompletedSetsAsTargets:'yes'},{schemaVersion:1,sourceSessionId:'other',useCompletedSetsAsTargets:true,extra:1}])bad(w.parseWorkoutSession({...clone(s),repeat}));bad(w.parseWorkoutSession({...clone(s),repeat:{schemaVersion:2,sourceSessionId:'other',useCompletedSetsAsTargets:true}}),'unsupportedSchema');
});
test('pure history rejects duplicate/corrupt/unselected data rather than returning a partial result',()=>{
 const good=session('good'),invalid=clone(session('bad',2));delete invalid.exercises[0].sets[0].reps;bad(w.selectWorkoutHistory([good,invalid],{to:'2026-01-01'}),'corruptData');bad(w.selectWorkoutHistory([good,good]),'corruptData');bad(w.calculateExerciseProgress([good,invalid],'push-up'),'corruptData');const timestamp=clone(good);timestamp.startedAt='2026-02-30T00:00:00.000Z';bad(w.workoutHistorySummary(timestamp),'corruptData');
});
test('corrupted JSON, invalid timestamps/incomplete sets and future schemas preserve all raw storage',async()=>{
 for(const mutate of [raw=>'bad json',raw=>{const s=JSON.parse(raw);s.sessions[0].startedAt='invalid';return JSON.stringify(s);},raw=>{const s=JSON.parse(raw);delete s.sessions[0].exercises[0].sets[0].reps;return JSON.stringify(s);},raw=>{const s=JSON.parse(raw);s.sessions[0].repeat={schemaVersion:2};return JSON.stringify(s);}]){
  const f=fixture();await f.seed([session('source')]);const head=JSON.parse(f.data.get(f.key+'/head')),key=f.key+'/'+head.slot;f.data.set(key,mutate(f.data.get(key)));const before=JSON.stringify([...f.data]),writes=f.events.length;for(const operation of [()=>f.api.getWorkoutHistorySnapshot(),()=>f.api.listWorkoutHistory(),()=>f.api.getWorkoutHistoryDetails('source'),()=>f.api.getExerciseProgress('russian-twist'),()=>f.api.prepareWorkoutRepeat('source'),()=>f.api.startWorkoutRepeat(request())])bad(await operation());assert.equal(f.events.length,writes);assert.equal(JSON.stringify([...f.data]),before);
 }
});
test('storage read failures propagate through all history/progress/repeat entry points without writes',async()=>{
 const f=fixture();await f.seed([session('source')]);const writes=f.events.length;f.hooks({beforeRead:()=>{throw Error('read unavailable');}});for(const operation of [()=>f.api.getWorkoutHistorySnapshot(),()=>f.api.listWorkoutHistory(),()=>f.api.getWorkoutHistoryDetails('source'),()=>f.api.getExerciseProgress('russian-twist'),()=>f.api.prepareWorkoutRepeat('source'),()=>f.api.startWorkoutRepeat(request())])bad(await operation(),'storageUnavailable');assert.equal(f.events.length,writes);
});
test('reads/repeat use only the existing workout namespace and do not create analytics/history copies',async()=>{
 const f=fixture();await f.seed([session('source')]);ok(await f.api.listWorkoutHistory());ok(await f.api.getWorkoutHistoryDetails('source'));ok(await f.api.getExerciseProgress('russian-twist'));ok(await f.api.startWorkoutRepeat(request()));assert.ok([...f.data.keys()].every(k=>[f.key+'/head',f.key+'/a',f.key+'/b'].includes(k)));assert.equal(currentState(f).sessions.filter(s=>s.id==='source').length,1);
});
test('details preserve completed/skipped/extra execution links for reliable future history rendering',()=>{
 const s=clone(managed(session('source',1,[row('russian-twist',[{reps:3},{reps:9}])]),1)),r=s.exercises[0],execution=s.execution.exercises[0];
 // One planned completed set, one planned skip, then one actual extra result.
 r.plannedSets.pop();execution.sets=[{...execution.sets[0]},{...execution.sets[1],status:'skipped',skippedAt:s.completedAt,resultSetId:undefined},{id:r.sets[1].id,order:2,source:'extra',status:'completed',resultSetId:r.sets[1].id}];
 const valid=ok(w.parseWorkoutSession(s)),d=ok(w.workoutHistoryDetails(valid,catalog));assert.equal(d.exercises[0].executionSets[2].source,'extra');assert.equal(d.exercises[0].executionSets[2].resultSetId,r.sets[1].id);assert.deepEqual(ok(w.prepareWorkoutRepeat(valid,true)).exercises[0].sets.map(s=>s.targets.targetReps),[3,9]);
});
test('incorrect catalog lookup identity cannot attach another exercise label to history',()=>{
 const d=ok(w.workoutHistoryDetails(session('a'),{getById:()=>catalog.getById('push-up')}));assert.equal(d.exercises[0].catalogAvailable,false);assert.equal(d.exercises[0].currentCatalogName,null);
});
test('a repeated workout can be executed/completed and becomes history with unchanged provenance',async()=>{
 const f=fixture();await f.seed([session('source')]);let s=ok(await f.api.startWorkoutRepeat(request()));const entry=s.exercises[0],slot=s.execution.exercises[0].sets[0];s=ok(await f.api.executeActiveWorkout(s,{type:'completeSet',exerciseInstanceId:entry.id,slotId:slot.id,resultId:'new-actual',measurements:{reps:6,weight:1000}},'2026-06-01T10:00:01.000Z'));s=ok(await f.api.executeActiveWorkout(s,{type:'complete'},'2026-06-01T10:00:02.000Z'));
 const d=ok(await f.api.getWorkoutHistoryDetails(s.id));assert.equal(d.repeatOrigin.sourceSessionId,'source');assert.equal(d.completedSetCount,1);assert.equal(ok(await f.api.listWorkoutHistory())[0].id,s.id);const g=ok(await f.api.getExerciseProgress('russian-twist')).groups[0];assert.equal(g.totalCompletedSets,2);assert.equal(g.lastRecordedWeight.weightGrams,1000);assert.equal(g.lastRecordedWeight.source.sessionId,s.id);
});
test('repeat retains the maximum supported legacy result count without truncation',async()=>{
 const f=fixture(),s=session('source',1,[row('russian-twist',Array.from({length:200},()=>({reps:1,weight:1})))]);await f.seed([s]);const repeat=ok(await f.api.startWorkoutRepeat(request()));assert.equal(repeat.exercises[0].plannedSets.length,200);assert.equal(new Set(repeat.exercises[0].plannedSets.map(s=>s.id)).size,200);assert.equal(repeat.exercises[0].plannedSets.at(-1).targetWeight,1);assert.equal(ok(await f.api.loadSession('source')).exercises[0].sets.length,200);
});
test('pure repeat builder rejects sparse/invalid identity matrices without throwing or mutating history',()=>{
 const s=session('source'),identity={id:'repeat',startedAt:'2026-06-01T10:00:00.000Z',exerciseIds:['new-row'],plannedSetIds:[['new-plan']],useCompletedSetsAsTargets:true},before=JSON.stringify(s);
 for(const patch of [{plannedSetIds:Array(1)},{plannedSetIds:[Array(1)]},{plannedSetIds:[[]]},{plannedSetIds:null},{exerciseIds:Array(1)},{useCompletedSetsAsTargets:undefined}])bad(w.createRepeatedWorkoutSession(s,{...identity,...patch},catalog));assert.equal(JSON.stringify(s),before);assert.equal(ok(w.createRepeatedWorkoutSession(s,identity,catalog)).exercises[0].plannedSets[0].targetReps,8);
});

test('history snapshot matches existing queries and details at one stored revision without writes',async()=>{
 const f=fixture(),cancel=session('cancel',3,[],{status:'cancelled',completedAt:undefined,cancelledAt:plus(date(3),1000)});
 await f.seed([session('a'),managed(session('b',2,[row('push-up',[{reps:12}])])),cancel]);
 const before=JSON.stringify([...f.data]),writes=f.events.length;
 for(const query of [{},{order:'oldestFirst',exerciseId:'push-up'},{templateId:'missing'},{status:'allTerminal'},{status:'cancelled'}]){
  let reads=0;f.hooks({beforeRead:async()=>{reads++;}});
  const snapshot=ok(await f.api.getWorkoutHistorySnapshot(query));assert.equal(reads,3);f.hooks();
  assert.equal(snapshot.revision,1);assert.deepEqual(snapshot.all,ok(await f.api.listWorkoutHistory()));
  assert.deepEqual(snapshot.history,ok(await f.api.listWorkoutHistory(query)));
  assert.deepEqual(snapshot.details,await Promise.all(snapshot.all.map(async s=>ok(await f.api.getWorkoutHistoryDetails(s.id)))));
  assert.ok(Object.isFrozen(snapshot));assert.ok(Object.isFrozen(snapshot.details));
 }
 assert.equal(f.events.length,writes);assert.equal(JSON.stringify([...f.data]),before);
});
test('invalid snapshot queries never read storage and corrupt snapshots fail without writes',async()=>{
 const f=fixture();let reads=0;f.hooks({beforeRead:async()=>{reads++;}});
 bad(await f.api.getWorkoutHistorySnapshot({order:'random'}),'invalidValue');assert.equal(reads,0);f.hooks();
 await f.seed([session('source')]);const head=JSON.parse(f.data.get(f.key+'/head'));f.data.set(f.key+'/'+head.slot,'{broken');
 const before=JSON.stringify([...f.data]),writes=f.events.length;
 bad(await f.api.getWorkoutHistorySnapshot(),'corruptData');assert.equal(f.events.length,writes);assert.equal(JSON.stringify([...f.data]),before);
});
