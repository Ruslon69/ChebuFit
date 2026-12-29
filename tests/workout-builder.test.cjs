'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const load=p=>require(path.join(process.env.CHEBUFIT_BUILD,p));
const {createWorkoutBuilderController:create}=load('features/workouts/application/WorkoutBuilderController.js');
const {createWorkoutTemplateListController:createList}=load('features/workouts/application/WorkoutTemplateListController.js');
const model=load('features/workouts/model/workoutBuilder.js'),w=load('features/workouts/index.js');
const layout=load('features/workouts/model/workoutBuilderLayout.js');
const {exerciseCatalog:catalog}=load('application/workouts/exerciseCatalog.js');
const {createKeyValueWorkoutRepository}=load('infrastructure/workouts/KeyValueWorkoutRepository.js');
const T0='2026-10-28T10:00:00.000Z',T1='2026-10-28T10:01:00.000Z';let sequence=0;
const ok=result=>{assert.equal(result.ok,true,JSON.stringify(result));return result.value;};
function fixture(){
 const scope='builder-'+(++sequence),data=new Map();let ids=0,clock=T0,writeHook;
 const storage={getItem:async k=>data.get(k)??null,setItem:async(k,v)=>{if(writeHook)await writeHook(k,v);data.set(k,v);}};
 const repository={...createKeyValueWorkoutRepository(storage,'real'),identity:scope};
 const service=w.createWorkoutService(repository,catalog,{nextId:()=>scope+'-'+(++ids),now:()=>clock});
 const editor=(id,port=service)=>create(port,catalog,{id,nextId:()=>scope+'-'+(++ids),now:()=>clock});
 return {data,service,editor,clock:v=>clock=v,hook:fn=>writeHook=fn};
}
const draft=editor=>editor.getSnapshot().draft;
const first=editor=>draft(editor).template.exercises[0];
async function ready(f,id){const e=f.editor(id);await e.load();assert.equal(e.getSnapshot().status,'ready');return e;}
async function saved(f){const e=await ready(f);e.text('name','Сила');e.addExercises(['russian-twist']);assert.equal(await e.save(),true);return draft(e).template;}

test('new editor verifies storage, starts empty and never writes until explicit save',async()=>{
 const f=fixture(),e=await ready(f);assert.equal(draft(e).name,'');assert.equal(e.getSnapshot().dirty,false);assert.equal(f.data.size,0);
 e.text('name','Сила');assert.equal(e.getSnapshot().dirty,true);assert.equal(f.data.size,0);assert.equal(await e.save(),true);
 const list=ok(await f.service.listTemplates());assert.equal(list.length,1);assert.equal(list[0].name,'Сила');assert.equal(e.getSnapshot().dirty,false);
});
test('editing preserves identity/creation and persists trimmed name, description and optional weight',async()=>{
 const f=fixture(),original=await saved(f);f.clock(T1);const e=await ready(f,original.id);e.text('name','  Сила B  ');e.text('description','  Спокойный темп  ');
 const row=first(e),set=row.plannedSets[0];e.target(set.id,'reps','12');e.target(set.id,'weight','');assert.equal(await e.save(),true);
 const value=ok(await f.service.loadTemplate(original.id));assert.equal(value.name,'Сила B');assert.equal(value.description,'Спокойный темп');assert.equal(value.createdAt,T0);assert.equal(value.updatedAt,T1);
 assert.deepEqual(value.exercises[0].plannedSets[0],{id:set.id,order:0,targetReps:12});
});
test('selection uses canonical catalog IDs, preserves selection order and creates distinct exercise/set IDs',async()=>{
 const f=fixture(),e=await ready(f);e.addExercises(['plank','russian-twist','plank']);
 assert.deepEqual(draft(e).template.exercises.map(r=>r.exerciseId),['plank','russian-twist','plank']);
 const ids=draft(e).template.exercises.flatMap(r=>[r.id,...r.plannedSets.map(s=>s.id)]);assert.equal(new Set(ids).size,6);
});
test('invalid or alias source selection is atomic and leaves the form unchanged',async()=>{
 const f=fixture(),e=await ready(f),before=draft(e);e.addExercises(['plank','not-a-real-exercise']);assert.equal(draft(e),before);
 e.addExercises(['seated-dumbbell-shoulder-press']);assert.equal(draft(e),before);e.addExercises(['EX-060']);assert.equal(draft(e),before);
});
test('exercise reordering/removal uses domain ordering and keeps raw unsaved input attached to set ID',async()=>{
 const f=fixture(),e=await ready(f);e.addExercises(['plank','russian-twist']);const row=first(e),set=row.plannedSets[0];e.target(set.id,'duration','30,125');e.moveExercise(row.id,1);
 assert.deepEqual(draft(e).template.exercises.map(r=>[r.exerciseId,r.order]),[['russian-twist',0],['plank',1]]);assert.equal(draft(e).inputs[set.id].duration,'30,125');
 e.removeExercise(draft(e).template.exercises[0].id);assert.equal(first(e).order,0);assert.equal(first(e).id,row.id);
});
test('adding/removing planned sets compacts order without overwriting invalid raw fields',async()=>{
 const f=fixture(),e=await ready(f);e.addExercises(['russian-twist']);const row=first(e),set=row.plannedSets[0];e.target(set.id,'weight','-2');e.addSet(row.id);
 assert.equal(draft(e).inputs[set.id].weight,'-2');assert.deepEqual(first(e).plannedSets.map(s=>s.order),[0,1]);e.removeSet(row.id,set.id);assert.equal(first(e).plannedSets[0].order,0);assert.equal(draft(e).inputs[set.id],undefined);
});
test('rep/weight decimal targets use exact integer grams and optional zero',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Точность');e.addExercises(['russian-twist']);const set=first(e).plannedSets[0];e.target(set.id,'reps','0');e.target(set.id,'weight','12,125');assert.equal(await e.save(),true);
 assert.equal(first(e).plannedSets[0].targetWeight,12125);assert.equal(first(e).plannedSets[0].targetReps,0);
 const reopened=await ready(f,draft(e).template.id);assert.equal(draft(reopened).inputs[set.id].weight,'12,125');
});
test('time/distance/load targets persist as milliseconds/millimeters/grams and can all be omitted',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Переноска');e.addExercises(['farmers-walk']);const set=first(e).plannedSets[0];e.target(set.id,'duration','45.25');e.target(set.id,'distance','20,5');e.target(set.id,'weight','10');assert.equal(await e.save(),true);
 assert.deepEqual(first(e).plannedSets[0],{id:set.id,order:0,targetWeight:10000,targetDuration:45250,targetDistance:20500});
 const reopened=await ready(f,draft(e).template.id);for(const field of ['duration','distance','weight'])reopened.target(set.id,field,'');assert.equal(await reopened.save(),true);assert.deepEqual(first(reopened).plannedSets[0],{id:set.id,order:0});
});
test('invalid numeric text, negatives, fractional reps, precision and overflow never reach storage',async()=>{
 for(const [field,value] of [['reps','-1'],['reps','1.5'],['reps','1e3'],['weight','-0'],['weight','1,0001'],['weight','1e3'],['weight','1.2.3'],['weight','9007199254740.992']]){
  const f=fixture(),e=await ready(f);e.text('name','Проверка');e.addExercises(['russian-twist']);const set=first(e).plannedSets[0];e.target(set.id,field,value);assert.equal(await e.save(),false,field+value);assert.ok(e.getSnapshot().errors[set.id+'.'+field]);assert.equal(f.data.size,0);assert.equal(draft(e).inputs[set.id][field],value);
 }
});
test('validation follows duplicate exercises and only clears edited or removed targets',async()=>{
 const f=fixture(),e=await ready(f);
 e.addExercises(['dumbbell-bench-press','dumbbell-bench-press']);
 const [a,b]=draft(e).template.exercises;
 e.addSet(b.id);
 const firstSet=a.plannedSets[0].id,secondSet=draft(e).template.exercises[1].plannedSets[1].id;
 e.target(firstSet,'reps','-1');
 e.target(secondSet,'weight','2,1234');
 assert.equal(await e.save(),false);
 const feedback=()=>model.firstBuilderError(draft(e),e.getSnapshot().errors,catalog);
 assert.match(feedback(),/Название тренировки/);
 e.text('name','Жим');
 assert.match(feedback(),/Упражнение 1 из 2\. Подход 1\. Повторы/);
 e.moveExercise(b.id,-1);
 assert.match(feedback(),/Жим гантелей лёжа\. Упражнение 1 из 2\. Подход 2\. Вес, кг/);
 e.target(secondSet,'reps','8');
 assert.equal(Object.keys(e.getSnapshot().errors).length,2);
 e.removeSet(b.id,secondSet);
 assert.deepEqual(Object.keys(e.getSnapshot().errors),[firstSet+'.reps']);
 assert.match(feedback(),/Упражнение 2 из 2\. Подход 1\. Повторы/);
 assert.equal(f.data.size,0);
 e.target(firstSet,'reps','10');
 assert.equal(feedback(),undefined);
 assert.equal(await e.save(),true);
});
test('name/description validation reports clear field errors and preserves raw input',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','   ');e.text('description','line\u0000line');assert.equal(await e.save(),false);assert.ok(e.getSnapshot().errors.name);assert.ok(e.getSnapshot().errors.description);assert.equal(draft(e).name,'   ');
 e.text('name','Сохранить');e.text('description','');assert.deepEqual(e.getSnapshot().errors,{});assert.equal(await e.save(),true);
});
test('unsaved tracking covers raw targets and can return to a pristine form without timestamp noise',async()=>{
 const f=fixture(),value=await saved(f),e=await ready(f,value.id);e.text('name','Новое');assert.ok(e.getSnapshot().dirty);e.text('name',value.name);assert.equal(e.getSnapshot().dirty,false);
 const set=first(e).plannedSets[0];e.target(set.id,'weight','-');assert.ok(e.getSnapshot().dirty);e.target(set.id,'weight','');assert.equal(e.getSnapshot().dirty,false);
 e.addExercises(['plank']);const row=draft(e).template.exercises[1];e.removeExercise(row.id);assert.equal(e.getSnapshot().dirty,false);
});
test('load/retry cannot replace an unsaved form',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Не терять');const before=draft(e);await e.load();assert.equal(draft(e),before);
});
test('double-save is locked synchronously and stays locked after acknowledged success',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Одна');let release;const gate=new Promise(r=>release=r);f.hook(()=>gate);
 const firstSave=e.save();assert.equal(e.getSnapshot().busy,true);assert.equal(await e.save(),false);e.text('name','Не менять во время записи');assert.equal(draft(e).name,'Одна');release();assert.equal(await firstSave,true);assert.equal(await e.save(),false);assert.equal(ok(await f.service.listTemplates()).length,1);
});
test('ordinary persistence failure preserves every draft field and allows an explicit retry',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Не терять');e.addExercises(['plank']);const before=draft(e);f.hook(()=>{throw Error('disk full');});assert.equal(await e.save(),false);assert.equal(draft(e),before);assert.ok(e.getSnapshot().dirty);assert.equal(e.getSnapshot().blocked,false);f.hook(null);assert.equal(await e.save(),true);
});
test('ambiguous write blocks retries while preserving and allowing edits to the unsaved form',async()=>{
 let writes=0;const f=fixture(),port={...f.service,saveTemplate:async()=>{writes++;return {ok:false,error:'writeUncertain'};}};const e=f.editor(undefined,port);await e.load();e.text('name','Сохранить позже');assert.equal(await e.save(),false);assert.equal(e.getSnapshot().blocked,true);assert.match(e.getSnapshot().error,/Перезапустите/);
 e.text('description','Черновик остался');await e.load();assert.equal(draft(e).description,'Черновик остался');assert.equal(await e.save(),false);assert.equal(writes,1);
});
test('corrupt and future-schema storage are never reset or shown as a new empty form',async()=>{
 for(const raw of ['{bad',JSON.stringify({schemaVersion:42})]){const f=fixture();f.data.set('@chebufit/workouts/real/head',raw);const e=f.editor();await e.load();assert.equal(e.getSnapshot().status,'failed');assert.equal(e.getSnapshot().draft,null);assert.equal(await e.save(),false);assert.equal(f.data.get('@chebufit/workouts/real/head'),raw);}
});
test('missing editor route does not create a replacement template',async()=>{
 const f=fixture(),e=f.editor('missing');await e.load();assert.equal(e.getSnapshot().status,'missing');assert.equal(await e.save(),false);assert.equal(f.data.size,0);
});
test('stale editor conflicts preserve its unsaved form and the newer durable version',async()=>{
 const f=fixture(),value=await saved(f),a=await ready(f,value.id),b=await ready(f,value.id);a.text('name','Первый');b.text('name','Второй');assert.equal(await a.save(),true);assert.equal(await b.save(),false);assert.equal(b.getSnapshot().failure.error,'conflict');assert.equal(draft(b).name,'Второй');assert.equal(ok(await f.service.loadTemplate(value.id)).name,'Первый');
});
test('list controller loads, deletes with the reviewed snapshot and prevents duplicate deletion',async()=>{
 const f=fixture(),value=await saved(f),list=createList(f.service);await list.load();assert.equal(list.getSnapshot().templates.length,1);const pending=list.remove(value);assert.equal(await list.remove(value),false);assert.equal(await pending,true);assert.equal(list.getSnapshot().templates.length,0);assert.equal(ok(await f.service.loadTemplate(value.id)),null);
});
test('delete confirmation cannot remove a template changed since it was displayed',async()=>{
 const f=fixture(),value=await saved(f),list=createList(f.service);await list.load();const e=await ready(f,value.id);e.text('name','Новее');assert.equal(await e.save(),true);assert.equal(await list.remove(value),false);assert.equal(list.getSnapshot().failure.error,'conflict');assert.equal(ok(await f.service.loadTemplate(value.id)).name,'Новее');
});
test('list failures retain last displayed data; ambiguous deletion blocks further writes',async()=>{
 const f=fixture(),value=await saved(f);let fail=false,writes=0;const list=createList({...f.service,listTemplates:()=>fail?Promise.resolve({ok:false,error:'corruptData'}):f.service.listTemplates(),deleteTemplate:async()=>{writes++;return {ok:false,error:'writeUncertain'};}});await list.load();fail=true;await list.load();assert.equal(list.getSnapshot().templates.length,1);assert.ok(list.getSnapshot().error);assert.equal(await list.remove(value),false);assert.equal(list.getSnapshot().blocked,true);assert.equal(await list.remove(value),false);assert.equal(writes,1);
});
test('picker search/group results use existing catalog semantics and accepted aliases',()=>{
 assert.equal(catalog.search({text:'медицинским мячом',group:'core'})[0].id,'russian-twist');assert.equal(catalog.search({text:'медицинским мячом',group:'chest'}).length,0);assert.equal(catalog.getAll().length,60);
 assert.deepEqual(model.targetFields('reps'),['reps','weight']);assert.deepEqual(model.targetFields('duration'),['duration','distance','weight']);
});
test('list count/date formatting and frozen snapshots remain stable',async()=>{
 assert.deepEqual([0,1,2,5,11,21].map(model.exerciseCount),['0 упражнений','1 упражнение','2 упражнения','5 упражнений','11 упражнений','21 упражнение']);
 const midnight = new Date(2026, 9, 29, 0, 0, 0).getTime();
 assert.match(model.formatTemplateDate(new Date(midnight - 1).toISOString()), /^28\s/);
 assert.match(model.formatTemplateDate(new Date(midnight).toISOString()), /^29\s/);
 const f=fixture(),e=await ready(f);assert.ok(Object.isFrozen(e.getSnapshot()));assert.ok(Object.isFrozen(draft(e)));assert.throws(()=>draft(e).name='mutate',TypeError);
});

test('multiline descriptions normalize CRLF and survive save/load without changing the schema',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Две части');e.text('description','  Разминка\r\n\r\nОсновная часть\rЗаминка  ');assert.equal(await e.save(),true);
 const value=ok(await f.service.loadTemplate(draft(e).template.id));assert.equal(value.description,'Разминка\n\nОсновная часть\nЗаминка');
 const reopened=await ready(f,value.id);assert.equal(draft(reopened).description,value.description);assert.equal(reopened.getSnapshot().dirty,false);
 const head=JSON.parse(f.data.get('@chebufit/workouts/real/head'));assert.equal(head.schemaVersion,1);
});
test('only template descriptions allow newlines; names and exercise notes remain strict',()=>{
 const original=ok(w.createWorkoutTemplate({id:'multi',name:'План',description:'Первая строка\nВторая строка',createdAt:T0}));
 assert.equal(w.parseWorkoutTemplate({...original,name:'Имя\nимя'}).ok,false);
 assert.equal(w.addTemplateExercise(original,{id:'row',exerciseId:'plank',notes:'note\nnote'},T0,catalog).ok,false);
 for(const text of ['bad\u0000text','bad\ttext','bad\rtext','x'.repeat(2001)])assert.equal(w.parseWorkoutTemplate({...original,description:text}).ok,false);
 assert.equal(w.parseWorkoutTemplate({...original,description:'x'.repeat(1998)+'\nx'}).ok,true);
});
test('editing multiline descriptions preserves dirty detection and clearing omits the field',async()=>{
 const f=fixture(),original=await saved(f),e=await ready(f,original.id);e.text('description','План\n\nТемп');assert.equal(e.getSnapshot().dirty,true);await e.load();assert.equal(draft(e).description,'План\n\nТемп');assert.equal(await e.save(),true);
 const reopened=await ready(f,original.id);reopened.text('description','\n  \n');assert.equal(await reopened.save(),true);assert.equal(Object.hasOwn(ok(await f.service.loadTemplate(original.id)),'description'),false);
});
test('description minimum reserves two readable lines and handles larger type without NaN layout values',()=>{
 assert.equal(layout.descriptionMinimumHeight(1),74);assert.ok(layout.descriptionMinimumHeight(1.8)>layout.descriptionMinimumHeight(1));assert.equal(layout.descriptionMinimumHeight(Infinity),74);assert.equal(layout.descriptionMinimumHeight(0),74);
});
test('save footer reserves safe-area spacing once and keeps a consistent keyboard gap',()=>{
 assert.equal(layout.workoutFooterBottomPadding(0,false),16);assert.equal(layout.workoutFooterBottomPadding(34,false),50);assert.equal(layout.workoutFooterBottomPadding(34,true),16);assert.equal(layout.workoutFooterBottomPadding(0,true),16);assert.equal(layout.workoutFooterBottomPadding(-10,false),16);
});
test('short messages retain distinct technical errors and paths inside the editor',async()=>{
 const f=fixture(),port={...f.service,saveTemplate:async()=>({ok:false,error:'storageUnavailable',path:'head.acknowledgement'})},e=f.editor(undefined,port);await e.load();e.text('name','Не потерять');e.text('description','Строка 1\nСтрока 2');assert.equal(await e.save(),false);
 assert.deepEqual(e.getSnapshot().failure,{ok:false,error:'storageUnavailable',path:'head.acknowledgement'});assert.ok(e.getSnapshot().error.length<120);assert.ok(!e.getSnapshot().error.includes('acknowledgement'));assert.equal(draft(e).description,'Строка 1\nСтрока 2');
 port.saveTemplate=value=>f.service.saveTemplate(value);assert.equal(await e.save(),true);assert.equal(e.getSnapshot().failure,null);
});
test('load/delete diagnostics keep original error detail while visible copy fits the action',async()=>{
 const f=fixture(),load={...f.service,listTemplates:async()=>({ok:false,error:'unsupportedSchema',path:'schemaVersion'})},e=f.editor(undefined,load);await e.load();assert.equal(e.getSnapshot().failure.path,'schemaVersion');assert.match(e.getSnapshot().error,/Обновите приложение/);
 const list=createList({listTemplates:async()=>({ok:false,error:'corruptData',path:'sessions.0'}),deleteTemplate:async()=>({ok:false,error:'conflict',path:'updatedAt'})});await list.load();assert.equal(list.getSnapshot().failure.path,'sessions.0');assert.equal(await list.remove(ok(w.createWorkoutTemplate({id:'one',name:'One',createdAt:T0}))),false);assert.equal(list.getSnapshot().failure.path,'updatedAt');assert.ok(!list.getSnapshot().error.includes('Правки'));
});
test('ambiguous writes retain multiline edits and the exact error until the editor closes',async()=>{
 const f=fixture();let writes=0;const e=f.editor(undefined,{...f.service,saveTemplate:async()=>{writes++;return {ok:false,error:'writeUncertain',path:'head'};}});await e.load();e.text('name','План');e.text('description','Разминка\nСиловая');assert.equal(await e.save(),false);e.text('description','Разминка\nСиловая\nЗаминка');await e.load();assert.equal(await e.save(),false);
 assert.equal(writes,1);assert.equal(e.getSnapshot().failure.path,'head');assert.equal(e.getSnapshot().blocked,true);assert.equal(draft(e).description,'Разминка\nСиловая\nЗаминка');assert.match(e.getSnapshot().error,/Перезапустите/);
});
test('arrow reordering preserves multiline copy, pending targets and IDs through persistence',async()=>{
 const f=fixture(),e=await ready(f);e.text('name','Порядок');e.text('description','День 1\nДень 2');e.addExercises(['russian-twist','plank']);const row=first(e),set=row.plannedSets[0];e.target(set.id,'weight','12,125');e.moveExercise(row.id,1);assert.equal(await e.save(),true);
 const value=ok(await f.service.loadTemplate(draft(e).template.id));assert.equal(value.exercises[1].id,row.id);assert.equal(value.exercises[1].plannedSets[0].targetWeight,12125);assert.equal(value.description,'День 1\nДень 2');
});
