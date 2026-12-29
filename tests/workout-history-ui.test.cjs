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
const p=load('features/workouts/model/historyPresentation.js');
const {getHistoryMessages}=load('features/workouts/model/historyMessages.js');
const {createWorkoutHistoryController:createHistory,createWorkoutHistoryRepeatController:createRepeat}=load('features/workouts/application/WorkoutHistoryController.js');
const filter=patch=>({...p.emptyHistoryFilters,...patch});
function inZone(zone,run){const before=process.env.TZ;process.env.TZ=zone;try{return run();}finally{if(before===undefined)delete process.env.TZ;else process.env.TZ=before;}}
test('local calendar filters use Amsterdam midnight rather than a raw UTC date',()=>inZone('Europe/Amsterdam',()=>{
 const q=ok(p.localHistoryQuery(filter({from:'01.07.2026',to:'01.07.2026'})));
 assert.equal(q.from,'2026-06-30T22:00:00.000Z');assert.equal(q.to,'2026-07-01T21:59:59.999Z');
}));
test('spring DST day is 23 hours and autumn DST day is 25 hours',()=>inZone('Europe/Amsterdam',()=>{
 for(const [text,hours]of[['29.03.2026',23],['25.10.2026',25]]){const q=ok(p.localHistoryQuery(filter({from:text,to:text})));assert.equal(Date.parse(q.to)-Date.parse(q.from)+1,hours*3600000);}
}));
test('negative offsets and year boundaries convert local day to canonical timestamps',()=>inZone('America/New_York',()=>{
 const q=ok(p.localHistoryQuery(filter({from:'31.12.2026',to:'31.12.2026'})));assert.equal(q.from,'2026-12-31T05:00:00.000Z');assert.equal(q.to,'2027-01-01T04:59:59.999Z');
}));
test('invalid dates, incomplete input and reversed local ranges are explicit errors',()=>{
 for(const from of ['31.02.2026','29.02.2026','00.01.2026','01.13.2026','2026-01-01','1.1.2026','01.01.0000','01.01.'])bad(p.localHistoryQuery(filter({from})),'invalidValue');
 bad(p.localHistoryQuery(filter({from:'02.01.2026',to:'01.01.2026'})));ok(p.localHistoryQuery(filter({from:'29.02.2028'})));assert.equal(ok(p.localHistoryQuery(filter({}))).from,undefined);
});
test('local day actually selects both near-midnight endpoints and excludes outside records',()=>inZone('Europe/Amsterdam',()=>{
 const make=(id,at)=>session(id,1,[row()],{startedAt:at,completedAt:plus(at,1000)}),query=ok(p.localHistoryQuery(filter({from:'01.07.2026',to:'01.07.2026'})));
 const all=[make('outside-before',plus(query.from,-1)),make('start',query.from),make('end',query.to),make('outside-after',plus(query.to,1))];assert.deepEqual(ok(w.selectWorkoutHistory(all,query)).map(s=>s.id),['end','start']);
}));
test('localized dates reflect local calendar rather than UTC day',()=>inZone('Europe/Amsterdam',()=>{assert.match(p.formatHistoryDate('2026-06-30T22:30:00.000Z','ru'),/1 июля 2026/);}));
test('exact numeric formatting retains three decimal places and large integer aggregate precision',()=>{
 assert.equal(p.historyNumber(12125,'ru',1000),'12,125');assert.equal(p.historyNumber(500,'en',1000),'0.5');assert.equal(p.historyNumber(0,'ru',1000),'0');assert.equal(p.historyNumber('9007199254740993125','en',1000).replace(/,/g,''),'9007199254740993.125');
});
test('exact formatter works on Hermes without Intl BigInt formatting support',()=>{
 const Original=Intl.NumberFormat;Intl.NumberFormat=function(...args){const formatter=new Original(...args);return {format:value=>{if(typeof value==='bigint')throw TypeError('Cannot convert BigInt to number');return formatter.format(value);}};};
 try{assert.equal(p.historyNumber('9007199254740993125','ru',1000),'9\u00a0007\u00a0199\u00a0254\u00a0740\u00a0993,125');}finally{Intl.NumberFormat=Original;}
});
test('detail rows render actual recorded metrics without planned targets or invented weights',()=>{
 const s=managed(session('source',1,[row('russian-twist',[{reps:3,weight:12125},{reps:5}])])),d=ok(w.workoutHistoryDetails(s,catalog)),rows=p.historySetRows(d.exercises[0],'ru');
 assert.equal(rows[0].text,'≈12,13 кг · 3 повт.');assert.equal(rows[1].text,'5 повт.');assert.equal(rows[2].text,'Пропущен');assert.equal(rows[2].status,'skipped');assert.ok(rows.every(r=>!r.text.includes('999')));
});
test('duration/distance detail rendering preserves recorded decimals and optional load',()=>{
 assert.equal(p.recordedSetText({id:'s',order:0,duration:30125,distance:20500},'ru'),'≈30,13 с · 20,5 м');assert.equal(p.recordedSetText({id:'s',order:0,reps:0,weight:0},'en'),'0 kg · 0 reps');
});
test('legacy details and missing templates retain frozen names and no invented skip rows',()=>{
 const d=ok(w.workoutHistoryDetails(session('old'),{getById:()=>null}));assert.equal(d.templateAvailable,false);assert.equal(d.exercises[0].currentCatalogName,null);assert.equal(p.historySetRows(d.exercises[0],'ru').length,1);assert.equal(p.historyName(d,getHistoryMessages('ru')),'Frozen workout');assert.equal(p.historyName({...d,name:null,currentTemplateName:'New name'},getHistoryMessages('ru')),'Тренировка без названия');
});
test('charts are chronological maxima per completed workout, not individual or skipped targets',()=>{
 const sources=[managed(session('b',2,[row('russian-twist',[{reps:5,weight:12125},{reps:8,weight:15000}])])),session('a',1,[row('russian-twist',[{reps:2,weight:500}])])],d=sources.map(s=>ok(w.workoutHistoryDetails(s,catalog)));
 assert.deepEqual(p.historyChartData(d,'russian-twist','weightReps','weight').map(p=>[p.sessionId,p.value]),[['a',500],['b',15000]]);
});
test('missing weights are absent chart points while explicit zero is retained',()=>{
 const d=[session('missing',1,[row('russian-twist',[{reps:5}])]),session('zero',2,[row('russian-twist',[{reps:1,weight:0}])])].map(s=>ok(w.workoutHistoryDetails(s,catalog)));
 assert.deepEqual(p.historyChartData(d,'russian-twist','weightReps','weight').map(p=>p.value),[0]);assert.equal(p.historyChartData([],'push-up','reps','reps').length,0);
});
test('duration-only and distance-only charts never generate weight points or combine tracking groups',()=>{
 const d=[session('timed',1,[row('farmers-walk',[{distance:20500}], 'duration'),row('russian-twist',[{duration:30125}],'duration')])].map(s=>ok(w.workoutHistoryDetails(s,catalog)));
 assert.deepEqual(p.historyChartData(d,'farmers-walk','duration','weight'),[]);assert.deepEqual(p.historyChartData(d,'farmers-walk','duration','duration'),[]);assert.equal(p.historyChartData(d,'farmers-walk','duration','distance')[0].value,20500);assert.deepEqual(p.historyChartData(d,'russian-twist','weightReps','weight'),[]);
});
test('dashboard counts completed workouts and sets with fixed 28-local-day frequency',()=>inZone('Europe/Amsterdam',()=>{
 const d=[session('a'),session('b',2),session('cancel',3,[row()],{status:'cancelled',completedAt:undefined})].map(s=>ok(w.workoutHistorySummary(s)));
 assert.deepEqual(p.trainingDashboard(d,new Date('2026-01-28T12:00:00Z')),{totalWorkouts:2,completedSets:2,activeLocalDays:2,recentWorkouts:2,workoutsPerWeek:0.5});
 assert.equal(p.trainingDashboard(d,new Date('2026-03-01T12:00:00Z')).recentWorkouts,0);
}));
test('metric choices adapt to duration-only, distance-only and bodyweight records',()=>{
 const base={trackingType:'duration',totalDurationMs:null,totalDistanceMm:'20000'};
 assert.deepEqual(p.historyChartMetrics(base),['distance']);assert.deepEqual(p.historyChartMetrics({...base,totalDurationMs:'1000',totalDistanceMm:null}),['duration']);assert.deepEqual(p.historyChartMetrics({...base,totalDurationMs:'1000'}),['duration','distance']);assert.deepEqual(p.historyChartMetrics({...base,trackingType:'reps'}),['reps']);
});
test('controller starts loading then publishes read-only history and exercise progress',async()=>{
 const f=fixture();await f.seed([session('a'),session('b',2)]);const c=createHistory(f.api),before=JSON.stringify([...f.data]);assert.equal(c.getSnapshot().phase,'loading');ok(await c.load());const s=c.getSnapshot();assert.equal(s.phase,'ready');assert.deepEqual(s.history.map(s=>s.id),['b','a']);assert.equal(s.selectedExerciseId,'russian-twist');assert.equal(s.progress.groups[0].totalCompletedSets,2);assert.equal(JSON.stringify([...f.data]),before);
});
test('controller sorting and filters use service ordering and preserve selection',async()=>{
 const f=fixture();await f.seed([session('a'),session('b',2,[row('push-up',[{reps:12}])])]);const c=createHistory(f.api);ok(await c.load());await c.selectExercise('push-up');ok(await c.load(filter({order:'oldestFirst',exerciseId:'push-up'})));assert.deepEqual(c.getSnapshot().history.map(s=>s.id),['b']);assert.equal(c.getSnapshot().all.length,2);assert.equal(c.getSnapshot().selectedExerciseId,'push-up');
});
test('invalid local dates do not change current results or read storage',async()=>{
 const f=fixture(),c=createHistory(f.api);ok(await c.load());const s=c.getSnapshot();bad(await c.load(filter({from:'31.02.2026'})));assert.equal(c.getSnapshot(),s);
});
test('empty state stays ready without fake exercise metrics',async()=>{
 const f=fixture(),c=createHistory(f.api);ok(await c.load());assert.equal(c.getSnapshot().phase,'ready');assert.deepEqual(c.getSnapshot().history,[]);assert.equal(c.getSnapshot().progress,null);assert.equal(c.getSnapshot().selectedExerciseId,null);
});
test('corrupt/unsupported/storage errors publish explicit failed state without writes',async()=>{
 for(const error of ['corruptData','unsupportedSchema','storageUnavailable']){const c=createHistory({getWorkoutHistorySnapshot:async()=>w.failure(error)});bad(await c.load(),error);assert.equal(c.getSnapshot().phase,'failed');assert.equal(c.getSnapshot().failure.error,error);assert.deepEqual(c.getSnapshot().history,[]);}
});
test('unexpected rejected reads become recoverable error state',async()=>{const c=createHistory({getWorkoutHistorySnapshot:async()=>{throw Error('offline');}});bad(await c.load(),'storageUnavailable');assert.equal(c.getSnapshot().phase,'failed');});
test('snapshot read errors never publish a partial successful dashboard',async()=>{
 const f=fixture();await f.seed([session('a')]);const c=createHistory({...f.api,getWorkoutHistorySnapshot:async()=>w.failure('storageUnavailable')});bad(await c.load());assert.equal(c.getSnapshot().phase,'failed');assert.deepEqual(c.getSnapshot().all,[]);
});
test('exercise selection discards stale responses and retains selected identity',async()=>{
 let firstResolve;const c=createHistory({getExerciseProgress:id=>id==='push-up'?new Promise(r=>firstResolve=r):Promise.resolve(w.success({exerciseId:id,groups:[]}))});const pending=c.selectExercise('push-up');await c.selectExercise('plank');firstResolve(w.success({exerciseId:'push-up',groups:[]}));await pending;assert.equal(c.getSnapshot().selectedExerciseId,'plank');assert.equal(c.getSnapshot().progress.exerciseId,'plank');
});
test('failed exercise selection clears old metrics and allows retry',async()=>{let fail=true;const c=createHistory({getExerciseProgress:async id=>fail?w.failure('storageUnavailable'):w.success({exerciseId:id,groups:[]})});await c.selectExercise('push-up');assert.equal(c.getSnapshot().progress,null);assert.equal(c.getSnapshot().progressFailure.error,'storageUnavailable');fail=false;await c.selectExercise('push-up');assert.equal(c.getSnapshot().progressFailure,null);});
test('overlapping loads discard stale list reads',async()=>{
 let resolve;const f=fixture(),c=createHistory({...f.api,getWorkoutHistorySnapshot:()=>new Promise(r=>resolve=r)});const old=c.load();const oldResolve=resolve,next=c.load();resolve(w.success({all:[],history:[],details:[],revision:0}));await next;oldResolve(w.failure('corruptData'));await old;assert.equal(c.getSnapshot().phase,'ready');
});
test('repeat requires confirmation and does not allocate an identity or write before approval',async()=>{
 let ids=0,calls=0;const c=createRepeat({startWorkoutRepeat:async()=>{calls++;}},'source',{nextId:()=>{ids++;return 'req';},canStart:()=>w.success()});bad(await c.start(true,false));assert.equal(ids,0);assert.equal(calls,0);
});
test('repeat protects active sessions and unsaved inputs without storage calls',async()=>{
 for(const path of ['activeSession','unsavedValues']){let calls=0;const c=createRepeat({startWorkoutRepeat:async()=>{calls++;}},'source',{nextId:()=>{throw Error();},canStart:()=>w.failure('conflict',path)});bad(await c.start(true,true),'conflict');assert.equal(calls,0);assert.equal(c.getSnapshot().failure.path,path);}
});
test('repeat uses real service, preserves historical record and supports active recovery',async()=>{
 const f=fixture();await f.seed([managed(session('source'))]);const source=ok(await f.api.loadSession('source')),c=createRepeat(f.api,'source',{nextId:()=> 'repeat-ui',canStart:()=>w.success()});const s=ok(await c.start(true,true));assert.equal(s.status,'inProgress');assert.equal(s.exercises[0].plannedSets[0].targetWeight,12500);assert.equal(s.exercises[0].plannedSets.length,1);assert.deepEqual(ok(await f.api.loadSession('source')),source);assert.equal(ok(await f.api.resumeActiveWorkout()).id,s.id);assert.equal(ok(await c.start(true,true)).id,s.id);
});
test('rapid repeat taps create only one request and one active workout',async()=>{
 const f=fixture();await f.seed([session('source')]);const c=createRepeat(f.api,'source',{nextId:()=> 'repeat-ui',canStart:()=>w.success()});const result=await Promise.all([c.start(false,true),c.start(false,true)]);assert.equal(result.filter(r=>r.ok).length,1);assert.equal(ok(await f.api.listActiveSessions()).length,1);
});
test('ordinary repeat storage failure reuses request identity and target intent on retry',async()=>{
 const f=fixture();await f.seed([session('source')]);let ids=0,requests=[],fail=true;const c=createRepeat({startWorkoutRepeat:async r=>{requests.push(r);return fail?w.failure('storageUnavailable'):f.api.startWorkoutRepeat(r);}},'source',{nextId:()=> 'repeat-ui-'+(++ids),canStart:()=>w.success()});bad(await c.start(true,true));fail=false;bad(await c.start(false,true),'conflict');ok(await c.start(true,true));assert.equal(ids,1);assert.deepEqual(requests[0],requests[1]);
});
test('ambiguous or thrown repeat failures block another write until app recovery',async()=>{
 for(const throws of [false,true]){let calls=0;const c=createRepeat({startWorkoutRepeat:async()=>{calls++;if(throws)throw Error('uncertain');return w.failure('writeUncertain');}},'source',{nextId:()=> 'repeat-ui',canStart:()=>w.success()});bad(await c.start(true,true),'writeUncertain');bad(await c.start(true,true),'writeUncertain');assert.equal(calls,1);assert.equal(c.getSnapshot().blocked,true);}
});
test('localized error states distinguish corruption, future schema, active conflict and uncertain writes',()=>{const ru=getHistoryMessages('ru');for(const [e,path,key]of[['corruptData',undefined,'corrupt'],['unsupportedSchema',undefined,'unsupported'],['writeUncertain',undefined,'uncertain'],['conflict','activeSession','activeConflict']])assert.equal(p.historyFailure(e,ru,path),ru[key]);});
test('unavailable repeat exercises are distinguished from history storage failures',()=>{const ru=getHistoryMessages('ru');assert.equal(p.historyFailure('unknownExercise',ru),ru.repeatError);assert.equal(p.historyFailure('invalidSession',ru),ru.repeatError);});
test('all history UI copy has matching Russian and English keys',()=>{const ru=getHistoryMessages('ru'),en=getHistoryMessages('en');assert.deepEqual(Object.keys(ru).sort(),Object.keys(en).sort());assert.ok(Object.values(en).every(v=>v.length));assert.equal(en.repeat,'Repeat workout');});
test('navigation paths preserve historical ID and route files bind the correct read screens',()=>{
 assert.deepEqual(p.historyRoutes.detail('session-id'),{pathname:'/workout-history/[id]',params:{id:'session-id'}});assert.equal(p.historyRoutes.list,'/workout-history');assert.equal(p.historyRoutes.progress,'/workout-progress');
 const fs=require('node:fs');for(const [file,name]of[['index','WorkoutHistoryScreen'],['[id]','WorkoutHistoryDetailScreen']])assert.ok(fs.readFileSync(path.join(__dirname,'../src/app/workout-history/'+file+'.tsx'),'utf8').includes(name));
});

test('display rounding is exact for large aggregates and distinguishes tiny nonzero values',()=>{
 assert.equal(p.historyDisplayNumber(12125,'ru',1000),'≈12,13');
 assert.equal(p.historyDisplayNumber(1,'en',1000),'<0.01');
 assert.equal(p.historyDisplayNumber(0,'en',1000),'0');
 assert.equal(p.historyDisplayNumber(99999,'en',1000),'≈100');
 assert.equal(p.historyDisplayNumber('9007199254740993125','en',1000),'≈9,007,199,254,740,993.13');
 assert.equal(p.historyDisplayNumber(12500,'ru',1000),'12,5');
 assert.equal(p.historyChartNumber(1234567,'ru',1000),'≈1,23 тыс.');
 assert.equal(p.historyNumber(12125,'ru',1000),'12,125');
});

test('history controller storage reads stay constant as saved history grows',async()=>{
 for(const count of [1,100]){
  const f=fixture();await f.seed(Array.from({length:count},(_,i)=>session('large-'+i)));
  let reads=0;f.hooks({beforeRead:async()=>{reads++;}});
  const before=JSON.stringify([...f.data]),writes=f.events.length,c=createHistory(f.api);
  ok(await c.load());assert.equal(c.getSnapshot().history.length,count);
  // The list, chart and metrics use the same head/slot/head read.
  assert.equal(c.getSnapshot().progress.groups[0].totalCompletedSets,count);
  assert.equal(reads,3);assert.equal(f.events.length,writes);assert.equal(JSON.stringify([...f.data]),before);c.dispose();
 }
});

test('home shows the active session before saved plans and never invents duration or results',()=>{
 const {todayWorkout}=load('features/today/model/liveOverview.js');
 const plan={name:'Saved plan',exercises:[{id:'plan-row'}]},active=session('active',1,[row()],{status:'inProgress',completedAt:undefined,name:'Ongoing'});
 const before=JSON.stringify({plan,active});
 assert.deepEqual(todayWorkout(active,[plan]),{title:'Ongoing',exerciseCount:1,active:true});
 assert.deepEqual(todayWorkout(null,[{name:'Empty',exercises:[]},plan]),{title:'Saved plan',exerciseCount:1,active:false});
 assert.equal(todayWorkout(null,[]),null);assert.equal(todayWorkout(session('completed'),[]),null);
 assert.equal(JSON.stringify({plan,active}),before);
 const copy=load('features/today/model/messages.js').getTodayMessages('ru');
 assert.equal(copy.workoutDetails(1),'1 упражнение');assert.equal(copy.workoutDetails(12),'12 упражнений');assert.equal(copy.workoutDetails(23),'23 упражнения');
});
test('home date and quick food entry agree on the local calendar across UTC midnight',()=>inZone('Asia/Tbilisi',()=>{
 const {todayClock}=load('features/today/model/liveOverview.js'),{quickFoodRoute}=load('application/quick-add/routes.js'),{createTodayFormatters}=load('features/today/model/messages.js');
 const now=new Date('2026-11-04T20:30:00.000Z');
 assert.equal(quickFoodRoute('food',now).params.date,'2026-11-05');
 assert.equal(quickFoodRoute('food',now).params.meal,'snacks');
 assert.match(createTodayFormatters('ru').date(todayClock(now).date),/5 ноября/);
 const afternoon=new Date('2026-11-05T10:30:00.000Z');
 assert.equal(todayClock(afternoon).greeting,'afternoon');
 assert.deepEqual(quickFoodRoute('barcode',afternoon),{pathname:'/scan-food',params:{date:'2026-11-05',meal:'lunch'}});
}));

test('progress and chart describe the same revision even when storage changes between selections', async () => {
  const f = fixture();
  const data = [
    managed(session('managed', 5, [row(), row('plank', [{ duration: 30000 }])])),
    session('legacy', 3, [row('plank', [{ duration: 15000, distance: 52500 }]), row('push-up', [{ reps: 12 }])]),
    session('old', 2, [row('russian-twist', [{ reps: 8, weight: 0 }]), row('russian-twist', [{ reps: 15 }], 'reps')]),
    session('cancelled', 1, [row('push-up', [{ reps: 99 }])], { status: 'cancelled', completedAt: undefined }),
  ];
  await f.seed(data);
  const c = createHistory(f.api);
  ok(await c.load(filter({ exerciseId: 'plank' })));
  const expected = new Map();
  for (const id of ['russian-twist', 'push-up', 'plank']) expected.set(id, ok(await f.api.getExerciseProgress(id)));
  const repo = f.repository();
  const first = ok(await repo.load());
  ok(await repo.save({ ...first, revision: 2, sessions: [...first.sessions, session('new', 6, [row('push-up', [{ reps: 7 }])])] }, 1));
  let reads = 0;
  f.hooks({ beforeRead: async () => { reads++; } });
  for (const [id, progress] of expected) {
    await c.selectExercise(id);
    assert.deepEqual(c.getSnapshot().progress, progress);
    assert.equal(c.getSnapshot().details.length, 3);
  }
  assert.equal(reads, 0);
  await c.selectExercise('push-up');
  ok(await c.load());
  assert.equal(reads, 3);
  assert.equal(c.getSnapshot().progress.groups[0].totalCompletedSets, 2);
  assert.equal(c.getSnapshot().details.length, 4);
  c.dispose();
});

test('history-only screen does not compute exercise metrics', async () => {
  const f = fixture();
  await f.seed([session('history-only')]);
  const c = createHistory(f.api, false);
  ok(await c.load());
  assert.equal(c.getSnapshot().history.length, 1);
  assert.equal(c.getSnapshot().progress, null);
  assert.equal(c.getSnapshot().selectedExerciseId, null);
  c.dispose();
});
